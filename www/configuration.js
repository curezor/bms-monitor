const $=i=>document.getElementById(i), show=t=>$('out').textContent=t, showOta=t=>$('s').textContent=t;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const crc32=u=>{let c=-1;for(let i=0;i<u.length;i++){c^=u[i];for(let j=0;j<8;j++)c=(c>>>1)^(0xEDB88320&-(c&1));}return((c^-1)>>>0).toString(16);};
// ---- Akses API melalui pengelola koneksi tunggal (bms-link.js) ----
// configuration-connection.js adalah satu-satunya file halaman ini yang memanggil
// BmsLink.start(). API umum memakai HTTP di WiFi dan BmsLink.api di BLE;
// kontrol Step Up memakai WebSocket yang sama di kedua mode agar respons relay cepat.
let csvDownloading=false;
const getHttpBase=()=>window.BmsLink&&typeof window.BmsLink.getHttpBase==='function'
  ? window.BmsLink.getHttpBase() : '';
const at=u=>{const base=getHttpBase();if(!base)throw Error('HTTP ESP32 tidak tersedia. Pastikan mode WiFi aktif dan terhubung.');return base+u;};

const splitApiText=(text,httpStatus=200)=>{
  const value=String(text??'');
  const split=value.indexOf('\n');
  const state=split<0?value.trim():value.slice(0,split).trim();
  const msg=split<0?'':value.slice(split+1).trim();
  return{state,msg,httpStatus,ok:httpStatus>=200&&httpStatus<300};
};

function getBleCommand(path){
  const parts=String(path||'').split('/').filter(Boolean);
  if(parts.shift()!=='api'||!parts.length)throw Error('Endpoint API tidak dikenal: '+path);
  return parts.join('_');
}

async function requestApi(url,options={}){
  const base=getHttpBase();
  if(base){
    const response=await fetch(base+url,{cache:'no-store',...options});
    return splitApiText(await response.text(),response.status);
  }

  const link=window.BmsLink;
  if(!link||typeof link.api!=='function'||typeof link.isOpen!=='function'||!link.isOpen()||link.getMode()!==1){
    throw Error('ESP32 belum terhubung. Pilih WiFi atau Bluetooth dan tunggu koneksi siap.');
  }

  // Rute /api/... dipetakan menjadi nama perintah BLE, mis. /api/cal/status
  // menjadi cal_status. Query string dan body form diteruskan sebagai parameter.
  const parsed=new URL(url,'http://bms.local');
  const command=getBleCommand(parsed.pathname);
  const params=Object.fromEntries(parsed.searchParams.entries());
  const body=options.body;
  if(body instanceof URLSearchParams){body.forEach((value,key)=>{params[key]=value;});}
  else if(typeof body==='string'&&body){
    const form=new URLSearchParams(body);
    form.forEach((value,key)=>{params[key]=value;});
  }else if(body&&typeof body==='object'){
    Object.entries(body).forEach(([key,value])=>{params[key]=value;});
  }

  const reply=await link.api(command,params);
  const code=Number(reply&&reply.code!==undefined?reply.code:200);
  const payload=reply&&reply.body!==undefined?reply.body:
    (reply&&reply.msg!==undefined?reply.msg:(reply&&reply.message!==undefined?reply.message:''));
  if(payload&&typeof payload==='object'){
    const state=String(payload.state??'');
    const msg=String(payload.msg??payload.message??'');
    return{state,msg,httpStatus:Number.isFinite(code)?code:200,ok:!Number.isFinite(code)||(code>=200&&code<300)};
  }
  return splitApiText(payload,Number.isFinite(code)?code:200);
}

const apiOta=(url,method='GET')=>requestApi(url,{method});

// ---- OTA, Test Data, & Kalibrasi CEDV ----
$('f').addEventListener('change',()=>{
  const file=$('f').files&&$('f').files[0];
  $('ota-file-name').textContent=file?file.name+' · '+(file.size>=1048576?(file.size/1048576).toFixed(2)+' MB':Math.max(1,Math.round(file.size/1024))+' KB'):'Belum ada file dipilih';
});
$('b').onclick=async()=>{
  if(!getHttpBase())return showOta('Upload firmware OTA menggunakan transfer file HTTP dan hanya tersedia melalui WiFi. Pindahkan koneksi ke WiFi terlebih dahulu.');
  const file=$('f').files[0];if(!file)return showOta('Pilih file .bin dulu');
  const q='?key='+encodeURIComponent($('k').value);$('b').disabled=true;
  try{
    showOta('Menghitung CRC...');const crc=crc32(new Uint8Array(await file.arrayBuffer()));
    let r=await apiOta('/api/ota/check'+q,'POST');
    for(let n=0;r.state==='CHECK'&&n<60;n++){await sleep(500);r=await apiOta('/api/ota/status'+q);}
    if(r.state!=='READY'){showOta((r.state==='CHECK'?'Waktu pemeriksaan OTA habis.\n':'Pemeriksaan OTA ditolak.\n')+r.msg);return;}
    const info=r.msg;
    await new Promise((ok,no)=>{const x=new XMLHttpRequest();x.open('POST',at('/api/ota/upload')+q+'&crc='+crc);x.setRequestHeader('Content-Type','application/octet-stream');
      x.upload.onprogress=e=>{const percent=e.total>0?Math.round(e.loaded/e.total*100):0;showOta(info+'\nMengirim '+percent+'%');};
      x.onload=()=>{if(x.status>=200&&x.status<300)ok();else no(new Error('HTTP '+x.status+': '+(x.responseText||'upload ditolak')));};
      x.onerror=()=>no(new Error('Koneksi upload terputus'));x.onabort=()=>no(new Error('Upload dibatalkan'));x.send(file);
    });
    do{await sleep(500);r=await apiOta('/api/ota/status'+q);}while(r.state==='VERIFY'||r.state==='RECEIVING');
    showOta((r.state==='REBOOT'?'':'OTA gagal / dibatalkan.\n')+r.msg);
  }catch(e){showOta('OTA tidak selesai: '+(e&&e.message?e.message:'koneksi terputus')+'\nPeriksa status perangkat sebelum mencoba ulang.');}
  finally{$('b').disabled=false;}
};
$('t').onclick=async()=>{
  $('t').disabled=true;try{showOta('Membaca BQ4050...');let r=await apiOta('/api/diag/start','POST');
    for(let n=0;r.state==='WAIT'&&n<40;n++){await sleep(500);r=await apiOta('/api/diag/result');}
    showOta(r.state==='WAIT'?'Waktu habis, coba lagi':r.msg);
  }catch(e){showOta('Koneksi terputus');}finally{$('t').disabled=false;}
};
const isLinkOpen=()=>Boolean(window.BmsLink&&typeof window.BmsLink.isOpen==='function'&&window.BmsLink.isOpen());
const getLinkMode=()=>window.BmsLink&&typeof window.BmsLink.getMode==='function'?Number(window.BmsLink.getMode()):0;

// ---- Step Up Power Control (GPIO0, aktif-low) ----
// Step Up dikendalikan lewat WebSocket yang sudah aktif (WiFi maupun BLE),
// sehingga tidak membuat koneksi HTTP baru setiap kali relay ditekan.
(()=>{
  const button=$('step-up-toggle'),stateLabel=$('step-up-state'),hint=$('step-up-hint');
  const toggleLabel=$('step-up-toggle-label');
  if(!button||!stateLabel)return;

  let knownOn=null,pending=false,refreshing=false,wasConnected=false;
  let syncAttempts=0,syncRetryTimer=null;
  const render=data=>{
    if(!data||typeof data.on!=='boolean')return;
    knownOn=data.on;
    syncAttempts=0;
    clearTimeout(syncRetryTimer);
    syncRetryTimer=null;
    button.setAttribute('aria-checked',String(knownOn));
    button.dataset.state=knownOn?'on':'off';
    if(toggleLabel)toggleLabel.textContent=knownOn?'ON':'OFF';
    stateLabel.textContent=knownOn
      ?'AKTIF · GPIO0 INPUT (aktif-low / level 0)'
      :'NONAKTIF · GPIO0 OUTPUT HIGH (3.3 V / level 1)';
    if(hint)hint.textContent=knownOn
      ?'Step Up aktif. GPIO0 berada pada mode INPUT (aktif-low).'
      :'Step Up nonaktif. GPIO0 ditahan pada OUTPUT HIGH (3.3 V).';
    button.disabled=pending||!isLinkOpen();
  };
  const parseReply=response=>{
    const code=Number(response&&response.code!==undefined?response.code:200);
    const body=String(response&&response.body!==undefined?response.body:'');
    const parsed=splitApiText(body,Number.isFinite(code)?code:200);
    if(!parsed.ok)throw Error(parsed.msg||'Perintah Step Up ditolak ESP32.');
    let data;try{data=JSON.parse(parsed.msg||'');}catch(_){throw Error('Balasan status Step Up tidak valid.');}
    if(!data||typeof data.on!=='boolean')throw Error('State Step Up tidak ditemukan pada balasan ESP32.');
    return data;
  };
  const requestStepUp=async(command,params={})=>{
    const link=window.BmsLink;
    if(!link||!link.isOpen()||typeof link.api!=='function')throw Error('ESP32 belum terhubung.');
    // Timeout pendek karena operasi GPIO hanya mengubah arah/level pin.
    return link.api(command,params,3000);
  };
  const refresh=async()=>{
    if(refreshing||!isLinkOpen())return;
    refreshing=true;
    try{render(parseReply(await requestStepUp('step_up_status')));}
    catch(error){
      console.warn('Status Step Up gagal:',error);
      if(knownOn===null){
        stateLabel.textContent='Status belum terbaca: '+(error&&error.message?error.message:'koneksi terputus');
        if(isLinkOpen()&&syncAttempts<3&&!syncRetryTimer){
          syncRetryTimer=setTimeout(()=>{syncRetryTimer=null;syncAttempts+=1;refresh();},800);
        }
      }
    }
    finally{refreshing=false;button.disabled=pending||!isLinkOpen()||knownOn===null;}
  };
  button.addEventListener('click',async()=>{
    if(pending||knownOn===null)return;
    if(!isLinkOpen()){stateLabel.textContent='ESP32 belum terhubung.';button.disabled=true;return;}
    const nextOn=!knownOn;
    pending=true;
    button.disabled=true;
    button.setAttribute('aria-busy','true');
    button.dataset.pendingState=nextOn?'on':'off';
    button.classList.add('is-pending');
    stateLabel.textContent=nextOn?'Mengaktifkan Step Up...':'Mematikan Step Up...';
    try{
      const response=await requestStepUp('step_up_set',{state:nextOn?'on':'off'});
      render(parseReply(response));
    }catch(error){
      stateLabel.textContent='Konfirmasi tertunda: '+(error&&error.message?error.message:'koneksi terputus')+'. Memeriksa state perangkat...';
      // Perintah bisa saja diterapkan ESP32 meski ACK terputus; baca state aktual.
      knownOn=null;
      await refresh();
    }finally{
      pending=false;
      button.setAttribute('aria-busy','false');
      button.classList.remove('is-pending');
      delete button.dataset.pendingState;
      button.disabled=!isLinkOpen()||knownOn===null;
    }
  });
  window.addEventListener('bms-configuration-message',event=>{
    const message=event.detail||{};
    if(message.type==='step_up')render(message);
  });
  window.addEventListener('bms-link-state',event=>{
    const connected=Boolean(event.detail&&event.detail.connected)&&isLinkOpen();
    if(!connected){
      wasConnected=false;
      clearTimeout(syncRetryTimer);
      syncRetryTimer=null;
      syncAttempts=0;
      button.disabled=true;
      return;
    }
    if(!wasConnected){
      wasConnected=true;
      knownOn=null;
      syncAttempts=0;
      button.disabled=true;
      stateLabel.textContent='Menyinkronkan state GPIO0...';
      refresh();
    }
  });
  window.addEventListener('pageshow',()=>{if(isLinkOpen())refresh();});
  if(isLinkOpen()){
    wasConnected=true;
    refresh();
  }
})();

const cal=async()=>{
  try{
    const r=await apiOta('/api/cal/status');const status=r.msg||r.state;const active=/^Mode:\s*AKTIF/im.test(status);
    $('c').textContent=status;$('cs').disabled=active;$('cx').disabled=!active;
    const download=$('csv-dl'),base=getHttpBase(),connected=isLinkOpen(),mode=getLinkMode();
    const blocked=active||csvDownloading||!connected;
    download.href=base?base+'/api/cal/csv':'#';
    download.setAttribute('aria-disabled',String(blocked));download.style.pointerEvents=blocked?'none':'';download.style.opacity=blocked?'.45':'';
    download.title=active?'Tekan Stop sebelum mengunduh CSV':(!connected?'ESP32 belum terhubung':(mode===1?'Download CSV melalui Bluetooth':'Download hasil kalibrasi CEDV'));
  }catch(e){
    $('c').textContent='Tidak dapat membaca status CEDV. Periksa koneksi ESP32.';
    const download=$('csv-dl'),base=getHttpBase(),connected=isLinkOpen();
    download.href=base?base+'/api/cal/csv':'#';
    download.setAttribute('aria-disabled','true');download.style.pointerEvents='none';download.style.opacity='.45';
    download.title=connected?'Status CEDV belum terbaca':'ESP32 belum terhubung';
  }
};

// Backend mengirim file CEDV dalam record biner 10-byte lewat BLE.
// Frontend memvalidasi offset + CRC32, lalu mengubahnya ke CSV yang sama
// dengan endpoint HTTP /api/cal/csv.
function decodeBase64Bytes(value){
  const binary=atob(String(value||''));
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return bytes;
}
function joinByteChunks(chunks,total){
  const joined=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){joined.set(chunk,offset);offset+=chunk.length;}
  return joined;
}
function formatBleCsv(raw){
  if(raw.byteLength%10!==0)throw Error('Ukuran data CSV BLE tidak sesuai format record 10 byte.');
  const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
  const rows=['waktu_s,sel1_mV,sel2_mV,arus_mA,suhu_C'];
  for(let offset=0;offset<raw.byteLength;offset+=10){
    const t=view.getUint16(offset,true),v1=view.getUint16(offset+2,true),v2=view.getUint16(offset+4,true);
    const ma=view.getInt16(offset+6,true),c10=view.getInt16(offset+8,true);
    rows.push(`${t},${v1},${v2},${ma},${(c10/10).toFixed(1)}`);
  }
  return rows.join('\n')+'\n';
}
async function saveCsvText(csvText,filename){
  const cap=window.Capacitor;
  const isNative=!!(cap&&typeof cap.isNativePlatform==='function'&&cap.isNativePlatform());
  if(isNative){
    const {Filesystem,Share}=cap.Plugins||{};
    if(!Filesystem||!Share)throw Error('Plugin Capacitor Filesystem/Share belum terpasang. Pastikan sudah npm install dan npx cap sync android.');
    const saved=await Filesystem.writeFile({path:filename,data:csvText,directory:'CACHE',encoding:'utf8'});
    await Share.share({title:'Export CSV Kalibrasi CEDV',files:[saved.uri],dialogTitle:'Simpan atau Bagikan CSV'});
    return;
  }
  const blob=new Blob([csvText],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),anchor=document.createElement('a');
  anchor.href=url;anchor.download=filename;anchor.style.display='none';
  document.body.appendChild(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function downloadCsvOverBle(){
  const link=window.BmsLink;
  if(!link||!link.isOpen()||Number(link.getMode())!==1)throw Error('Koneksi Bluetooth belum siap.');
  let expectedSize=null,received=0,chunks=[];
  let resolveEnd,rejectEnd,settled=false;
  const ended=new Promise((resolve,reject)=>{resolveEnd=resolve;rejectEnd=reject;});
  // Tangani rejection lebih awal; csv_end dapat datang sebelum balasan csv_get selesai diproses.
  ended.catch(()=>{});
  const finishError=error=>{if(settled)return;settled=true;rejectEnd(error instanceof Error?error:Error(String(error)));};
  const onMessage=event=>{
    const message=event.detail||{};
    if(message.type==='csv'){
      try{
        const offset=Number(message.off),bytes=decodeBase64Bytes(message.data);
        if(!Number.isInteger(offset)||offset!==received)throw Error('Urutan potongan CSV BLE tidak valid.');
        chunks.push(bytes);received+=bytes.length;
        const progress=expectedSize>0?Math.min(100,Math.floor(received/expectedSize*100)):0;
        $('c').textContent=`Mengunduh CSV melalui Bluetooth... ${progress}% (${received}/${expectedSize||'...'} byte)`;
      }catch(error){finishError(error);}
    }else if(message.type==='csv_end'&&!settled){settled=true;resolveEnd(message);}
  };
  window.addEventListener('bms-configuration-message',onMessage);
  const timeout=setTimeout(()=>finishError(Error('Waktu unduh CSV BLE habis. Periksa koneksi Bluetooth dan coba lagi.')),120000);
  try{
    $('c').textContent='Memulai unduhan CSV melalui Bluetooth...';
    const startReply=await link.api('csv_get');
    const code=Number(startReply&&startReply.code!==undefined?startReply.code:200);
    const body=String(startReply&&startReply.body!==undefined?startReply.body:'');
    if(code<200||code>=300)throw Error(body||`Backend menolak unduhan CSV (HTTP ${code}).`);
    const parsed=splitApiText(body,code);
    if(parsed.state!=='OK'||!/^\d+$/.test(parsed.msg))throw Error(body||'Backend tidak memulai transfer CSV.');
    expectedSize=Number(parsed.msg);
    const end=await ended;
    const endSize=Number(end.size),endCrc=String(end.crc||'').toLowerCase().replace(/^0x/,'').padStart(8,'0');
    if(received!==expectedSize||received!==endSize)throw Error(`Ukuran CSV tidak cocok (${received}/${expectedSize}, backend ${endSize} byte).`);
    const raw=joinByteChunks(chunks,received);
    const actualCrc=crc32(raw).toLowerCase().padStart(8,'0');
    if(actualCrc!==endCrc)throw Error(`CRC CSV tidak cocok (diterima ${actualCrc}, backend ${endCrc}).`);
    const csvText=formatBleCsv(raw);
    const stamp=new Date().toISOString().replace(/[-:T]/g,'').slice(0,14);
    const filename='cedv_log_'+stamp+'.csv';
    await saveCsvText(csvText,filename);
    const ack=await link.api('csv_ok',{crc:actualCrc});
    const ackCode=Number(ack&&ack.code!==undefined?ack.code:200);
    if(ackCode<200||ackCode>=300)throw Error(String(ack&&ack.body||'CSV berhasil disimpan, tetapi backend belum menerima konfirmasi CRC.'));
    $('c').textContent=`CSV berhasil diunduh melalui Bluetooth (${received} byte).`;
  }finally{
    clearTimeout(timeout);window.removeEventListener('bms-configuration-message',onMessage);
  }
}
$('cs').onclick=async()=>{
  $('cs').disabled=true;try{let r=await apiOta('/api/cal/start','POST');
    if(r.state==='CONFIRM'){if(!confirm('CSV kalibrasi lama belum diunduh. Memulai ulang akan menimpa data lama. Lanjutkan?'))return;r=await apiOta('/api/cal/start?force=1','POST');}
    $('c').textContent=r.msg||r.state;setTimeout(cal,500);
  }catch(e){$('c').textContent='Gagal memulai kalibrasi: koneksi ESP32 terputus.';}finally{$('cs').disabled=false;}
};
$('cx').onclick=async()=>{
  $('cx').disabled=true;try{const r=await apiOta('/api/cal/stop','POST');$('c').textContent=r.msg||r.state;setTimeout(cal,1000);}
  catch(e){$('c').textContent='Gagal menghentikan kalibrasi: koneksi ESP32 terputus.';}finally{$('cx').disabled=false;}
};
$('csv-dl').addEventListener('click',async e=>{
  const download=$('csv-dl'),base=getHttpBase(),mode=getLinkMode();
  if(download.getAttribute('aria-disabled')==='true'){
    e.preventDefault();$('c').textContent='Tekan Stop sebelum mengunduh CSV atau tunggu koneksi ESP32 siap.';return;
  }
  if(!base&&mode!==1){e.preventDefault();$('c').textContent='ESP32 belum terhubung. Tunggu koneksi siap lalu coba lagi.';return;}
  if(!base&&mode===1){
    e.preventDefault();if(csvDownloading)return;
    csvDownloading=true;download.style.pointerEvents='none';download.style.opacity='.45';
    try{await downloadCsvOverBle();}
    catch(err){const msg=err&&err.message?String(err.message):String(err||'');$('c').textContent='Gagal mengunduh CSV BLE: '+(msg||'koneksi terputus.');}
    finally{csvDownloading=false;cal();}
    return;
  }
  download.href=base+'/api/cal/csv';
  const cap=window.Capacitor,isNative=!!(cap&&typeof cap.isNativePlatform==='function'&&cap.isNativePlatform());
  if(!isNative)return;
  e.preventDefault();if(csvDownloading)return;
  const {Filesystem,Share}=cap.Plugins||{};
  if(!Filesystem||!Share){$('c').textContent='Plugin Capacitor Filesystem/Share belum terpasang. Pastikan sudah npm install dan npx cap sync android.';return;}
  csvDownloading=true;const prevText=download.textContent;download.textContent='Mengunduh CSV...';download.style.pointerEvents='none';download.style.opacity='.45';
  try{
    const res=await fetch(base+'/api/cal/csv',{cache:'no-store'});if(!res.ok){const errText=await res.text().catch(()=> '');throw new Error('HTTP '+res.status+(errText?': '+errText.trim():''));}
    const csvText=await res.text(),disp=res.headers.get('content-disposition')||'',match=/filename\*?=(?:UTF-8''|")?([^";\r\n]+)/i.exec(disp);
    const stamp=new Date().toISOString().replace(/[-:T]/g,'').slice(0,14),rawName=match?decodeURIComponent(match[1].replace(/["']/g,'')):'cedv_cal_'+stamp+'.csv';
    const filename=rawName.replace(/[^a-zA-Z0-9._-]/g,'_')||('cedv_cal_'+stamp+'.csv');
    const saved=await Filesystem.writeFile({path:filename,data:csvText,directory:'CACHE',encoding:'utf8'});
    await Share.share({title:'Export CSV Kalibrasi CEDV',files:[saved.uri],dialogTitle:'Simpan atau Bagikan CSV'});
  }catch(err){const msg=err&&err.message?String(err.message):String(err||'');if(!/cancel/i.test(msg))$('c').textContent='Gagal export CSV: '+(msg||'koneksi terputus.');}
  finally{csvDownloading=false;download.textContent=prevText;cal();}
});
setInterval(cal,5000);
cal();

// ---- Data Flash R&W & Command Sender ----
const KEY='bq4050_df';
const DEFAULT_TAGS=['Umum','Kalibrasi','Proteksi','Pengisian','Lifetime','Lainnya'];
const CUSTOM_TAG='__custom__';
let items=[];
try{const a=JSON.parse(localStorage.getItem(KEY));if(Array.isArray(a))items=a.filter(x=>x&&typeof x==='object').map(x=>({name:String(x.name||'Tanpa nama'),addr:String(x.addr||'').toUpperCase(),size:['1','2','4'].includes(String(x.size))?String(x.size):'2',value:x.value===undefined?'':String(x.value),tag:String(x.tag||'Lainnya').trim()||'Lainnya'})).filter(x=>/^0x[0-9A-F]{4}$/i.test(x.addr));}catch(e){items=[];}
let selectedSavedIndex=null;
const hex=s=>{const m=/^\s*(0x)?([0-9a-f]{1,4})\s*$/i.exec(s);return m?'0x'+m[2].toUpperCase().padStart(4,'0'):null;};
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(items));return true;}catch(e){alert('Gagal menyimpan di browser. Periksa ruang penyimpanan lokal.');return false;}};
const updateSavedCount=()=>{$('saved-total').textContent=String(items.length);};
const updateTagOptions=selected=>{
  const select=$('tag-select'),tags=[...new Set([...DEFAULT_TAGS,...items.map(x=>String(x.tag||'Lainnya').trim()).filter(Boolean)])],current=selected===undefined?select.value:selected;
  select.replaceChildren();tags.forEach(tag=>select.add(new Option(tag,tag)));select.add(new Option('Custom...',CUSTOM_TAG));select.value=tags.includes(current)?current:'Umum';$('tag-custom').hidden=select.value!==CUSTOM_TAG;
};
const updateSelectedSavedLabel=()=>{const item=selectedSavedIndex!==null?items[selectedSavedIndex]:null;$('selected-saved').textContent=item?'Dipilih: '+item.name+' · '+item.addr+' · '+item.tag:'Belum ada alamat tersimpan yang dipilih.';};
const closeSavedDialog=()=>{const dialog=$('saved-dialog');if(typeof dialog.close==='function'&&dialog.open)dialog.close();else dialog.removeAttribute('open');};
const renderSavedTable=()=>{
  const tbody=$('saved-tbody');tbody.replaceChildren();
  const query=$('saved-search').value.trim().toLocaleLowerCase('id');
  const filtered=items.map((item,index)=>({item,index})).filter(({item})=>!query||[item.name,item.addr,item.tag,item.value].some(value=>String(value||'').toLocaleLowerCase('id').includes(query)));
  $('saved-dialog-count').textContent=filtered.length+' dari '+items.length+' alamat tersimpan · dikelompokkan berdasarkan tag.';
  if(!filtered.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=4;td.className='saved-empty';td.textContent=items.length?'Tidak ada data yang cocok dengan pencarian.':'Belum ada alamat tersimpan. Simpan alamat terlebih dahulu.';tr.append(td);tbody.append(tr);return;}
  const groups=new Map();filtered.forEach(entry=>{const tag=entry.item.tag||'Lainnya';if(!groups.has(tag))groups.set(tag,[]);groups.get(tag).push(entry);});
  [...groups.keys()].sort((a,b)=>a.localeCompare(b,'id')).forEach(tag=>{
    const entries=groups.get(tag),heading=document.createElement('tr');heading.className='tag-heading';
    const headingCell=document.createElement('td');headingCell.colSpan=4;headingCell.textContent=tag+' · '+entries.length+' data';heading.append(headingCell);tbody.append(heading);
    entries.sort((a,b)=>a.item.name.localeCompare(b.item.name,'id')).forEach(({item,index})=>{
      const tr=document.createElement('tr');tr.dataset.pickIndex=String(index);tr.tabIndex=0;tr.setAttribute('role','button');
      tr.setAttribute('aria-label','Pilih '+item.name+', alamat '+item.addr);
      if(index===selectedSavedIndex)tr.classList.add('selected');
      const name=document.createElement('td');name.textContent=item.name;
      const address=document.createElement('td');address.className='saved-address';address.textContent=item.addr;
      const size=document.createElement('td');size.textContent=item.size+' byte';
      const value=document.createElement('td');value.textContent=item.value===''?'—':item.value;
      tr.append(name,address,size,value);tbody.append(tr);
    });
  });
};
const pickSavedItem=index=>{
  const item=items[index];if(!item)return;
  selectedSavedIndex=index;clearMeta();
  $('addr').value=item.addr;$('size').value=item.size;$('name').value=item.name;$('val').value=item.value||'';$('val').inputMode=item.size==='4'?'decimal':'numeric';
  updateTagOptions(item.tag);updateSelectedSavedLabel();renderSavedTable();closeSavedDialog();
  if(matchMedia('(max-width:920px)').matches)$('df').scrollIntoView({behavior:'smooth',block:'start'});
};
$('open-saved').addEventListener('click',()=>{$('saved-search').value='';renderSavedTable();const dialog=$('saved-dialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');});
$('saved-close').addEventListener('click',closeSavedDialog);
$('saved-search').addEventListener('input',renderSavedTable);
$('saved-tbody').addEventListener('click',event=>{const row=event.target.closest('tr[data-pick-index]');if(row)pickSavedItem(Number(row.dataset.pickIndex));});
$('saved-tbody').addEventListener('keydown',event=>{if(event.key!=='Enter'&&event.key!==' ')return;const row=event.target.closest('tr[data-pick-index]');if(row){event.preventDefault();pickSavedItem(Number(row.dataset.pickIndex));}});
$('saved-dialog').addEventListener('click',event=>{if(event.target===$('saved-dialog'))closeSavedDialog();});
$('tag-select').addEventListener('change',()=>{const custom=$('tag-select').value===CUSTOM_TAG;$('tag-custom').hidden=!custom;if(custom)$('tag-custom').focus();else $('tag-custom').value='';});
const validFlashAddress=addr=>{const value=addr?Number.parseInt(addr,16):NaN;return Number.isInteger(value)&&value>=0x4000&&value<=0x5FFF;};
let meta=null,busy=false;
const float32FromHex=hexValue=>{
  const raw=Number.parseInt(String(hexValue).replace(/^0x/i,''),16);
  if(!Number.isFinite(raw)||!/^0x[0-9a-f]{8}$/i.test(hexValue))return '';
  const buffer=new ArrayBuffer(4),view=new DataView(buffer);view.setUint32(0,raw,true);
  const value=view.getFloat32(0,true);return Number.isFinite(value)?String(value):'';
};
const clearMeta=()=>{meta=null;$('info').hidden=true;$('val').inputMode=$('size').value==='4'?'decimal':'numeric';$('rd').disabled=$('wr').disabled=busy;};
const fillForm=r=>{
  const t=String(r.Type??'').trim().toUpperCase().replace(/\s+/g,''),d=String(r.Default??'').trim();
  const m=/^(U|I|H|UINT|INT)(1|2|8|16)$/.exec(t);
  const isFloat32=/^(?:F4(?:\(4BYTE\))?|F32|FLOAT|FLOAT32)$/.test(t);
  const size=isFloat32?'4':(m?(m[2]==='1'||m[2]==='8'?'1':'2'):'');
  const big=!isFloat32&&/^(?:[UIH]4|[UIH]32|F\d*|S\d*|U?INT32|FLOAT|STRING)$/.test(t);
  meta={signed:!!m&&(m[1]==='I'||m[1]==='INT'),big,float32:isFloat32};
  selectedSavedIndex=null;
  const normalizedAddress=hex(String(r.Address??''));
  $('addr').value=normalizedAddress||String(r.Address??'').trim().toUpperCase();$('name').value=String(r.Name??'');
  if(size)$('size').value=size;
  let v='';
  if(isFloat32){
    v=/^0x[0-9a-f]{8}$/i.test(d)?float32FromHex(d):(d!==''&&Number.isFinite(Number(d))?String(Number(d)):'');
  }else if(size){
    if(/^0x[0-9a-f]+$/i.test(d)){let n=parseInt(d,16);const max=2**(8*Number(size));if(meta.signed&&n>=max/2&&n<max)n-=max;v=String(n);}
    else if(m&&m[1]!=='H'&&/^-?\d+$/.test(d))v=d;
  }
  $('val').value=v;$('val').inputMode=isFloat32?'decimal':(meta.signed?'text':'numeric');
  const addressValid=!!normalizedAddress&&validFlashAddress(normalizedAddress);
  $('rd').disabled=busy||!addressValid;$('wr').disabled=busy||!addressValid||big;
  $('info').textContent='Tipe '+(r.Type||'tidak diketahui')+', min '+(r.Min||'-')+', max '+(r.Max||'-')+', default '+(d||'-')+' '+(r.Units||'')+'.'
    +(big?' Hanya bisa Read untuk tipe ini.':isFloat32?' F4 Float32: siap Read/Write (4 byte).':size?' Siap Read/Write.':' Ukuran tidak dikenali; pilih tipe data secara manual.');
  $('info').hidden=false;updateSelectedSavedLabel();
};
$('addr').addEventListener('input',()=>{clearMeta();selectedSavedIndex=null;updateSelectedSavedLabel();});
$('size').addEventListener('change',()=>{clearMeta();$('val').inputMode=$('size').value==='4'?'decimal':'numeric';selectedSavedIndex=null;updateSelectedSavedLabel();});
$('save').onclick=()=>{
  const addr=hex($('addr').value),name=$('name').value.trim();if(!addr||!name)return alert('Isi alamat dan nama yang valid.');
  if(!validFlashAddress(addr))return alert('Alamat Data Flash harus berada pada rentang 0x4000–0x5FFF sesuai backend.');
  let tag=$('tag-select').value;
  if(tag===CUSTOM_TAG){tag=$('tag-custom').value.trim();if(!tag)return alert('Masukkan nama tag custom terlebih dahulu.');if(tag===CUSTOM_TAG)return alert('Nama tag tersebut tidak dapat digunakan. Pilih nama tag lain.');if(tag.length>32)return alert('Nama tag maksimal 32 karakter.');}
  const value=$('val').value.trim(),item={name,addr,size:$('size').value,value,tag};let index=items.findIndex(x=>x.addr===addr);
  if(index<0){items.push(item);index=items.length-1;}else items[index]=item;
  if(!store())return;selectedSavedIndex=index;updateTagOptions(tag);$('tag-custom').value='';updateSavedCount();updateSelectedSavedLabel();renderSavedTable();
  $('info').hidden=false;$('info').textContent='Alamat '+addr+' berhasil disimpan pada kategori '+tag+'.';
};
$('del').onclick=()=>{
  if(selectedSavedIndex===null||!items[selectedSavedIndex])return alert('Pilih alamat dari tabel tersimpan terlebih dahulu.');
  const item=items[selectedSavedIndex];if(!confirm('Hapus "'+item.name+'" ('+item.addr+') dari daftar tersimpan?'))return;
  items.splice(selectedSavedIndex,1);if(!store())return;selectedSavedIndex=null;updateTagOptions();updateSavedCount();updateSelectedSavedLabel();renderSavedTable();
};
const run=async params=>{
  if(busy)return;busy=true;document.querySelectorAll('#rd,#wr,#send').forEach(b=>b.disabled=true);
  const api=async(url,opt)=>{const response=await requestApi(url,opt);return[response.state,response.msg];};
  try{
    show('Memproses...');let [s,m]=await api('/api/job',{method:'POST',body:new URLSearchParams(params)});
    if(s==='ID'){const id=m;let polls=0;do{await sleep(250);[s,m]=await api('/api/result?id='+encodeURIComponent(id),{cache:'no-store'});polls++;}while(s==='WAIT'&&polls<120);if(s==='WAIT')m='Backend belum mengembalikan hasil dalam 30 detik.\nJangan ulangi Write/Command sebelum memeriksa kondisi gauge.';}
    show(m||s);
  }catch(e){show('Koneksi terputus. Hasil belum diketahui.');}
  finally{busy=false;const address=hex($('addr').value),canReadWrite=!!address&&validFlashAddress(address);$('rd').disabled=!canReadWrite;$('wr').disabled=!canReadWrite||!!(meta&&meta.big);$('send').disabled=false;}
};
$('rd').onclick=()=>{const addr=hex($('addr').value);if(!addr)return alert('Alamat tidak valid');if(!validFlashAddress(addr))return alert('Alamat Data Flash harus berada pada rentang 0x4000–0x5FFF sesuai backend.');run({type:'read',addr,size:$('size').value});};
$('wr').onclick=()=>{
  const addr=hex($('addr').value),size=$('size').value,value=$('val').value.trim();if(!addr)return alert('Alamat tidak valid');
  if(!validFlashAddress(addr))return alert('Alamat Data Flash harus berada pada rentang 0x4000–0x5FFF sesuai backend.');
  if(meta&&meta.big)return alert('Tipe ini belum didukung untuk Write.');
  if(size==='4'){
    const number=Number(value);
    if(value===''||!Number.isFinite(number)||!Number.isFinite(Math.fround(number)))return alert('Nilai F4 harus berupa angka desimal Float32 yang valid.');
    if(confirm('Tulis '+number+' sebagai F4 / Float32 (4 byte) ke '+addr+'?'))run({type:'write',addr,size,value:String(number)});
    return;
  }
  const n=Number(value),span=size==='1'?256:65536,signed=meta&&meta.signed;
  if(!/^-?\d+$/.test(value)||n<(signed?-span/2:0)||n>(signed?span/2-1:span-1))return alert('Nilai tidak valid');
  const raw=String(n<0?n+span:n);if(confirm('Tulis '+value+(n<0?' (dikirim sebagai '+raw+')':'')+' ('+size+' byte) ke '+addr+'?'))run({type:'write',addr,size,value:raw});
};
$('cmd').onchange=()=>$('ccmd').hidden=$('cmd').value!=='';
$('send').onclick=()=>{
  const addr=hex($('cmd').value||$('ccmd').value);if(!addr)return alert('Command tidak valid');
  const warnings={'0x0028':'\nPERINGATAN: menghapus Lifetime Data gauge.','0x002A':'\nPERINGATAN: menghapus Black Box gauge.','0x0022':'\nPERINGATAN: toggle FET_EN (1<->0); FET dapat langsung OFF.','0x0F00':'\nBAHAYA: masuk ROM Mode; gauge dapat berhenti bekerja.','0x0030':'\nPERINGATAN: gauge akan di-SEAL.'};
  const warn=warnings[addr]||'';if(confirm('Kirim command '+addr+'?'+warn))run({type:'cmd',addr});
};
updateTagOptions();updateSavedCount();updateSelectedSavedLabel();renderSavedTable();

// ---- Database Data Flash CSV Lokal ----
(()=>{
  'use strict';const CSV_KEY='bq4050_csv_database_v1';const FIELDS=['Class','Subclass','Address','Type','Name','Min','Max','Default','Units'];
  const el=id=>document.getElementById(id);let csvRows=[];
  const parseCsv=text=>{
    text=String(text||'').replace(/^\uFEFF/,'');const rows=[];let row=[],field='',quoted=false,line=1,rowLine=1;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(quoted){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else quoted=false;}else{field+=ch;if(ch==='\n')line++;}}
      else if(ch==='"'&&field.length===0)quoted=true;
      else if(ch===','){row.push(field);field='';}
      else if(ch==='\r'||ch==='\n'){row.push(field);field='';if(row.some(v=>String(v).trim()!==''))rows.push({values:row,line:rowLine});row=[];if(ch==='\r'&&text[i+1]==='\n')i++;line++;rowLine=line;}
      else field+=ch;
    }
    if(quoted)throw new Error('CSV memiliki tanda kutip yang tidak berpasangan.');
    if(field.length||row.length){row.push(field);if(row.some(v=>String(v).trim()!==''))rows.push({values:row,line:rowLine});}
    if(!rows.length)throw new Error('File CSV kosong.');
    const header=rows.shift().values.map(v=>String(v).trim().toLowerCase());
    if(header.length!==FIELDS.length||FIELDS.some(name=>!header.includes(name.toLowerCase())))throw new Error('Header harus berisi tepat 9 kolom: '+FIELDS.join(', ')+'.');
    const index=FIELDS.map(name=>header.indexOf(name.toLowerCase())),result=[];
    for(const entry of rows){const values=entry.values;if(values.length!==FIELDS.length)throw new Error('Baris '+entry.line+' memiliki '+values.length+' kolom, seharusnya 9.');
      const item={};FIELDS.forEach((name,i)=>item[name]=String(values[index[i]]??'').trim());
      if(!item.Class||!item.Address)throw new Error('Class atau Address kosong pada baris '+entry.line+'.');
      if(!/^0x[0-9a-f]+$/i.test(item.Address))throw new Error('Format Address tidak valid pada baris '+entry.line+': '+item.Address);result.push(item);
    }
    if(!result.length)throw new Error('Header ditemukan, tetapi tidak ada baris data.');return result;
  };
  const showMessage=(message,isError=false)=>{el('csv-status').textContent=message;el('csv-status').style.color=isError?'var(--err)':'';};
  const updateClassOptions=()=>{
    const select=el('csv-class'),previous=select.value;select.replaceChildren(new Option('-- Pilih Class --',''));
    const classes=[...new Set(csvRows.map(row=>row.Class))].sort((a,b)=>a.localeCompare(b,'id'));classes.forEach(name=>select.add(new Option(name,name)));
    select.disabled=csvRows.length===0;el('csv-search').disabled=csvRows.length===0;if(classes.includes(previous))select.value=previous;renderTable();
  };
  const renderTable=()=>{
    const tbody=el('csv-tbody');tbody.replaceChildren();const selectedClass=el('csv-class').value,query=el('csv-search').value.trim().toLocaleLowerCase('id');
    if(!csvRows.length){tbody.innerHTML='<tr><td colspan="9" class="csv-muted">Upload CSV terlebih dahulu.</td></tr>';el('csv-count').textContent='Belum ada data';return;}
    if(!selectedClass&&!query){tbody.innerHTML='<tr><td colspan="9" class="csv-muted">Pilih Class atau ketik kata kunci pencarian untuk menampilkan data.</td></tr>';el('csv-count').textContent=csvRows.length+' data tersimpan · belum difilter';return;}
    const filtered=csvRows.filter(row=>{if(selectedClass&&row.Class!==selectedClass)return false;if(!query)return true;return FIELDS.some(field=>String(row[field]).toLocaleLowerCase('id').includes(query));});
    el('csv-count').textContent=filtered.length+' dari '+csvRows.length+' data';
    if(!filtered.length){tbody.innerHTML='<tr><td colspan="9" class="csv-muted">Data tidak ditemukan.</td></tr>';return;}
    const fragment=document.createDocumentFragment();
    filtered.forEach(row=>{
      const tr=document.createElement('tr'),addressCell=document.createElement('td'),code=document.createElement('code');code.textContent=row.Address;addressCell.append(code);tr.append(addressCell);tr.tabIndex=0;tr.setAttribute('role','button');tr.setAttribute('aria-label','Pilih '+row.Name+', alamat '+row.Address);
      const pick=()=>{tbody.querySelector('tr.on')?.classList.remove('on');tr.classList.add('on');fillForm(row);if(matchMedia('(max-width:920px)').matches)el('df').scrollIntoView({behavior:'smooth',block:'start'});};
      tr.addEventListener('click',pick);tr.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick();}});
      ['Class','Subclass','Name','Type','Min','Max','Default','Units'].forEach(field=>{const td=document.createElement('td');if(['Type','Min','Max','Default'].includes(field))td.className='opt';td.textContent=row[field];tr.append(td);});fragment.append(tr);
    });tbody.append(fragment);
  };
  const csvInput=el('csv-file');csvInput.disabled=false;
  csvInput.addEventListener('change',async event=>{
    const chosen=event.target.files&&event.target.files[0];el('csv-file-name').textContent=chosen?chosen.name:'Belum ada file dipilih';const file=chosen;if(!file)return;
    try{const parsed=parseCsv(await file.text());localStorage.setItem(CSV_KEY,JSON.stringify(parsed));csvRows=parsed;el('csv-class').value='';el('csv-search').value='';updateClassOptions();showMessage(file.name+' · '+csvRows.length+' data berhasil dibaca dan disimpan di browser ini. File tidak dikirim ke ESP32.');}
    catch(error){showMessage(error.message||'Gagal membaca CSV.',true);}finally{event.target.value='';}
  });
  el('csv-class').addEventListener('change',renderTable);el('csv-search').addEventListener('input',renderTable);
  el('csv-clear').addEventListener('click',()=>{if(!csvRows.length)return;if(!confirm('Hapus database CSV yang tersimpan di browser ini?'))return;localStorage.removeItem(CSV_KEY);csvRows=[];el('csv-class').value='';el('csv-search').value='';updateClassOptions();showMessage('Database CSV lokal sudah dihapus.');});
  try{const saved=localStorage.getItem(CSV_KEY);if(saved){const parsed=JSON.parse(saved);if(Array.isArray(parsed)){csvRows=parsed.filter(row=>row&&FIELDS.every(field=>typeof row[field]==='string'));updateClassOptions();if(csvRows.length)showMessage(csvRows.length+' data dimuat dari penyimpanan browser lokal.');}}}
  catch(error){showMessage('Data CSV lokal tidak dapat dibaca. Hapus lalu upload ulang file CSV.',true);}
})();