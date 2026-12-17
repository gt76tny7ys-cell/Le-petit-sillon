/* Le Petit Sillon - mesures agrégées, aucun identifiant ni cookie. */
(()=>{try{if(navigator.globalPrivacyControl||navigator.doNotTrack==='1'||new URLSearchParams(location.search).get('stats')==='off')return;
const base='/Le-petit-sillon';if(location.pathname!==base&&!location.pathname.startsWith(base+'/'))return;
let path=location.pathname.slice(base.length).replace(/\/index\.html$/,'/');if(!path.endsWith('/'))path+='/';if(!path)path='/';
if(!(/^\/$/.test(path)||/^\/(?:guides|portraits|jeux|numeros)(?:\/[a-z0-9-]+){0,3}\/$/.test(path))||path.startsWith('/guides/recette/'))return;
const send=()=>fetch("https://script.google.com/macros/s/AKfycbxhJQpan_iylpGF-8_Mf9CDwVcMvLL05IMzv55CJZOErqgjP0KYEurj37ACFcwvK0uR/exec",{method:'POST',mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,body:new URLSearchParams({mode:'stats',event:'vue',page:path})}).catch(()=>{});
if(document.visibilityState==='visible')send();else{const visible=()=>{if(document.visibilityState==='visible'){document.removeEventListener('visibilitychange',visible);send()}};document.addEventListener('visibilitychange',visible);}
}catch(_){}})();
