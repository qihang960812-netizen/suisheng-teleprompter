const $=id=>document.getElementById(id);
export function setupCamera() {
  const video=$('camera'),button=$('cameraToggle');
  let stream,token=0;
  function stopCamera(){
    token++;
    stream?.getTracks().forEach(t=>t.stop());
    stream=null;
    video.srcObject=null;
    video.hidden=true;
    button.disabled=false;
    button.textContent='打开前置摄像头预览';
    button.setAttribute('aria-pressed','false');
  }
  button.onclick=async()=>{
    if(stream){stopCamera();return;}
    const current=++token;
    button.disabled=true;
    try{
      const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}}});
      if(token!==current||document.hidden){media.getTracks().forEach(t=>t.stop());return;}
      stream=media;
      stream.getVideoTracks()[0].onended=stopCamera;
      video.srcObject=stream;
      video.hidden=false;
      await video.play();
      if(current!==token)return;
      button.textContent='关闭前置摄像头预览';
      button.setAttribute('aria-pressed','true');
    } catch {
      if(token===current){stopCamera();button.textContent='请允许相机权限，点此重试';}
    } finally {if(token===current)button.disabled=false;}
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera()});
  window.addEventListener('pagehide',stopCamera);
}
export function setupOffline(){
  const hint=$('offlineStatus');
  const standalone=navigator.standalone||matchMedia('(display-mode: standalone)').matches;
  $('install').hidden=standalone;
  $('install').onclick=()=>{$('settings').close();$('installDialog').showModal()};
  if(location.protocol==='file:'){ $('install').hidden=true; hint.textContent='本地打开时可用定速滚动。语音和相机功能建议在网站中使用。';return; }
  if(!('serviceWorker' in navigator))return;
  hint.textContent='正在准备离线提词…';
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
  .then(()=>navigator.serviceWorker.ready)
  .then(()=>{hint.textContent='定速滚动可离线使用。语音跟读可能需要联网。'})
  .catch(()=>{hint.textContent='暂时无法缓存，请联网使用。'});
}
