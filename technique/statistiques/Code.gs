// Le Petit Sillon — serveur générique Google Apps Script (V1, à valider).
// Installer dans un projet Apps Script LIÉ à la banque éditoriale.
// Les propriétés de script BREVO_API_KEY et TURNSTILE_SECRET sont confidentielles.
const SITE='https://gt76tny7ys-cell.github.io/Le-petit-sillon/';
const HOST='gt76tny7ys-cell.github.io';
const LIST_ID=3;
const TAB='Catalogue des guides';
const TTL=30*24*60*60*1000;
const LEGACY_PDF='https://raw.githubusercontent.com/gt76tny7ys-cell/Le-petit-sillon/main/Le%20Petit%20Sillon-Guide%20Travaux-Novembre%202026.pdf';

function props_(){return PropertiesService.getScriptProperties();}
function prop_(name){const v=props_().getProperty(name);if(!v)throw Error('Configuration manquante : '+name);return v;}
function sheet_(){return SpreadsheetApp.openById(prop_('CATALOGUE_ID')).getSheetByName(TAB);}
function catalog_(){
  const rows=sheet_().getDataRange().getDisplayValues().slice(1);
  const items=rows.filter(r=>r[0]&&r[4]&&r[5]==='PRÊT').map(r=>({id:r[0],number:Number(r[1]),title:r[2],date:r[3],file:r[4],description:r[6]}));
  const ids=new Set();
  for(const g of items){if(!/^guide-\d+$/.test(g.id)||!Number.isSafeInteger(g.number)||g.number<1||!g.title||g.title.length>200||ids.has(g.id))throw Error('Catalogue invalide');ids.add(g.id);}
  return items.sort((a,b)=>b.number-a.number);
}
function esc_(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function page_(title,body){
  return HtmlService.createHtmlOutput('<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_top"><style>*{box-sizing:border-box}body{font:17px/1.6 Arial,sans-serif;color:#292929;margin:0}header{background:#FCEDEF;text-align:center;padding:24px;color:#A71B36;font-weight:bold}main{max-width:680px;margin:32px auto;padding:0 20px}a{color:#A71B36}button{background:#A71B36;color:white;border:0;border-radius:8px;padding:14px 20px;font:inherit;cursor:pointer}</style></head><body><header>LE PETIT SILLON<br>Un peu d’immo, beaucoup de chez nous</header><main><h1>'+esc_(title)+'</h1>'+body+'<p><a href="'+SITE+'guides/">Retour aux guides</a></p></main></body></html>').setTitle(title).addMetaTag('viewport','width=device-width, initial-scale=1');
}
function api_(method,path,body,allow404){
  const cfg={method:method,headers:{'api-key':prop_('BREVO_API_KEY'),accept:'application/json'},muteHttpExceptions:true};
  if(body!==undefined){cfg.contentType='application/json';cfg.payload=JSON.stringify(body);}
  const r=UrlFetchApp.fetch('https://api.brevo.com/v3'+path,cfg);
  const status=r.getResponseCode();
  if(status===404&&allow404)return null;
  if(status<200||status>=300)throw Error('Brevo '+method+' '+path.split('/').slice(0,2).join('/')+' : '+status);
  return r.getContentText()?JSON.parse(r.getContentText()):{};
}
function ensureOptions_(guides){
  const all=api_('get','/contacts/attributes').attributes||[];
  const required=['NOM','PRENOM','OPT_IN','GUIDES_DEMANDES'];
  if(required.some(n=>!all.some(a=>a.name===n)))throw Error('Attribut Brevo manquant');
  const attr=all.find(a=>a.name==='GUIDES_DEMANDES');
  if(attr.type!=='multiple-choice'||!Array.isArray(attr.multiCategoryOptions))throw Error('GUIDES_DEMANDES : type ou options inattendus');
  const existing=attr.multiCategoryOptions;
  const missing=guides.map(g=>g.title).filter(t=>!existing.includes(t));
  if(missing.length)api_('put','/contacts/attributes/normal/GUIDES_DEMANDES',{multiCategoryOptions:[...new Set(existing.concat(missing))]});
}
function sender_(){
  const email=prop_('BREVO_SENDER_EMAIL');
  return {name:'Le Petit Sillon',email:email};
}
function verifyCaptcha_(token){
  if(typeof token!=='string'||!token||token.length>2048)return false;
  const r=UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'post',payload:{secret:prop_('TURNSTILE_SECRET'),response:token},muteHttpExceptions:true});
  if(r.getResponseCode()!==200)return false;
  const v=JSON.parse(r.getContentText());
  return v.success===true&&v.hostname===HOST&&v.action==='guide_request';
}
function b64_(bytes){return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/,'');}
function sig_(id,exp){return b64_(Utilities.computeHmacSha256Signature(id+'.'+exp,prop_('SIGNING_KEY')));}
function same_(a,b){if(typeof a!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
function link_(g,base,exp){return base+'?mode=download&guide='+encodeURIComponent(g.id)+'&exp='+exp+'&sig='+encodeURIComponent(sig_(g.id,exp));}
function privatePdf_(g){
  const f=DriveApp.getFileById(g.file);
  if(f.getMimeType()!=='application/pdf'||f.getSharingAccess()!==DriveApp.Access.PRIVATE||f.getSize()>15*1024*1024)throw Error('PDF inaccessible, non privé ou trop lourd');
  return f;
}
function allowedDownload_(p,now){
  if(!/^guide-\d+$/.test(p.guide||'')||!/^\d{13}$/.test(p.exp||''))return false;
  const exp=Number(p.exp);
  return exp>=now&&exp<=now+TTL+60000&&same_(p.sig,sig_(p.guide,p.exp));
}
function doGet(e){
  const p=e&&e.parameter||{};
  try{
    if(p.mode==='catalogue'){
      const publicItems=catalog_().map(g=>({id:g.id,number:g.number,title:g.title,date:g.date,description:g.description}));
      // JSONP fixe, réservé aux informations publiques : aucune donnée de contact ni ID Drive.
      return ContentService.createTextOutput('LPS_GUIDES('+JSON.stringify(publicItems).replace(/</g,'\\u003c')+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
    }
    if(p.mode==='download'&&allowedDownload_(p,Date.now())){
      const g=catalog_().find(x=>x.id===p.guide);
      if(!g)return page_('Guide indisponible','<p>Merci de renouveler votre demande.</p>');
      const bytes=privatePdf_(g).getBlob().getBytes();
      const b=Utilities.base64Encode(bytes);
      const filename='Le-Petit-Sillon-Guide-'+g.number+'.pdf';
      const countStats=p.stats!=='off';
      if(countStats)statsAdd_([['lien_pdf',g.id]]);
      const clickStats=countStats?'if(!navigator.globalPrivacyControl&&navigator.doNotTrack!=="1"&&window.google&&google.script&&google.script.run)google.script.run.recordPdfClick('+JSON.stringify(g.id)+','+JSON.stringify(p.exp)+','+JSON.stringify(p.sig)+');':'';
      return page_(g.title,'<p>Votre guide est prêt. Ce lien est valable 30 jours à compter de votre demande.</p><button id="dl">Télécharger le PDF</button><script>document.getElementById("dl").addEventListener("click",()=>{'+clickStats+'const raw=atob("'+b+'");const chunks=[];for(let i=0;i<raw.length;i+=65536){const part=raw.slice(i,i+65536);chunks.push(Uint8Array.from(part,c=>c.charCodeAt(0)))}const u=URL.createObjectURL(new Blob(chunks,{type:"application/pdf"}));const a=document.createElement("a");a.href=u;a.download="'+filename+'";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)});</script>');
    }
    return page_('Bibliothèque des guides','<p>Pour recevoir gratuitement nos guides, utilisez le formulaire du Petit Sillon.</p>');
  }catch(err){console.error('GET : '+String(err.message||err).slice(0,120));return page_('Guide indisponible','<p>Merci de renouveler votre demande ou de nous contacter.</p>');}
}
function select_(p,all){
  const ids=[...new Set(p.guides||[])];
  if(!ids.length||ids.length>all.length)throw Error('Sélection invalide');
  const selected=ids.map(id=>all.find(g=>g.id===id));
  if(selected.some(g=>!g))throw Error('Sélection invalide');
  return selected;
}
function throttle_(email){
  const key='req_'+b64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,email));
  const lock=LockService.getScriptLock();lock.waitLock(5000);
  try{const c=CacheService.getScriptCache();if(c.get(key))return false;c.put(key,'1',60);return true;}finally{lock.releaseLock();}
}
function doPost(e){
  if(e&&e.parameter&&e.parameter.mode==='stats')return statsView_(e);
  try{
    if(!e||!e.parameter||!e.parameters||e.contentLength>20000)return page_('Demande invalide','<p>Veuillez remplir le formulaire.</p>');
    const p=e.parameter;
    const email=String(p.email||'').trim().toLowerCase();
    const nom=String(p.nom||'').trim(),prenom=String(p.prenom||'').trim();
    if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!nom||!prenom||nom.length>100||prenom.length>100||p.website)return page_('Demande invalide','<p>Merci de vérifier vos coordonnées.</p>');
    if(!verifyCaptcha_(p['cf-turnstile-response']))return page_('Vérification expirée','<p>Merci de revenir au formulaire et de réessayer.</p>');
    const all=catalog_(),selected=select_(e.parameters,all);
    selected.forEach(privatePdf_);
    if(!throttle_(email))return page_('Demande récente','<p>Une demande vient déjà d’être traitée. Vérifiez votre messagerie avant de réessayer.</p>');
    ensureOptions_(all);
    const previous=api_('get','/contacts/'+encodeURIComponent(email),undefined,true);
    const attrs={NOM:nom,PRENOM:prenom,GUIDES_DEMANDES:selected.map(g=>g.title)};
    if(p.optin==='1')attrs.OPT_IN=true;
    else if(!previous)attrs.OPT_IN=false;
    // Ne jamais réabonner un contact désinscrit par simple demande de guide.
    api_('post','/contacts',{email:email,attributes:attrs,listIds:[LIST_ID],updateEnabled:true});
    const saved=api_('get','/contacts/'+encodeURIComponent(email));
    const requested=saved.attributes&&saved.attributes.GUIDES_DEMANDES;
    if(!Array.isArray(requested)||requested.length!==attrs.GUIDES_DEMANDES.length||!attrs.GUIDES_DEMANDES.every(t=>requested.includes(t)))throw Error('Choix Brevo non confirmé');
    const base=ScriptApp.getService().getUrl();
    if(!base||!/^https:\/\/script\.google\.com\/.*\/exec$/.test(base))throw Error('Déploiement web absent');
    const exp=String(Date.now()+TTL);
    const excludeStats=statsExcluded_(email);
    const items=selected.map(g=>'<li style="margin:12px 0"><a href="'+esc_(link_(g,base,exp)+(excludeStats?'&stats=off':''))+'">'+esc_(g.title)+'</a></li>').join('');
    api_('post','/smtp/email',{sender:sender_(),replyTo:{email:'sfauvarque@noovimo.fr'},to:[{email:email}],subject:'Vos guides pratiques | Le Petit Sillon',htmlContent:'<html lang="fr"><body><p>Bonjour '+esc_(prenom)+',</p><p>Merci pour votre intérêt pour Le Petit Sillon ! Voici les guides que vous avez demandés :</p><ul>'+items+'</ul><p>Vos liens sont valables 30 jours. Vous pourrez toujours demander à nouveau les guides depuis notre site.</p><p>Bonne lecture !<br>Steven Fauvarque<br>Le Petit Sillon — Un peu d’immo, beaucoup de chez nous</p></body></html>',tags:['petit-sillon-guides']});
    if(!excludeStats)statsAdd_([['demande','tous'],['email','tous'],...(!previous?[['contact','tous']]:[]),...selected.map(g=>['guide_demande',g.id])]);
    return page_('Votre demande a bien été enregistrée','<p>Vos guides ont été confiés à notre service d’envoi par e-mail. Vérifiez également vos courriers indésirables.</p>');
  }catch(err){console.error('POST : '+String(err.message||err).slice(0,120));return page_('Envoi non confirmé','<p>Nous n’avons pas pu confirmer l’envoi. Vous pouvez réessayer ou nous contacter à <a href="mailto:sfauvarque@noovimo.fr">sfauvarque@noovimo.fr</a>.</p>');}
}
// À exécuter manuellement UNE FOIS depuis l’éditeur Apps Script (pas depuis le site).
// N’affiche jamais les secrets. Copie le PDF historique vers un fichier Drive privé.
function initialiser_(){
  const p=props_();
  if(!p.getProperty('CATALOGUE_ID')){
    const ss=SpreadsheetApp.getActiveSpreadsheet();
    if(!ss)throw Error('Script non lié : renseigner CATALOGUE_ID');
    p.setProperty('CATALOGUE_ID',ss.getId());
  }
  prop_('BREVO_API_KEY');prop_('TURNSTILE_SECRET');
  if(!p.getProperty('SIGNING_KEY'))p.setProperty('SIGNING_KEY',[Utilities.getUuid(),Utilities.getUuid(),Utilities.getUuid()].join(''));
  const list=api_('get','/contacts/lists/'+LIST_ID);
  if(!String(list.name||'').includes('Guides'))throw Error('Liste Brevo inattendue');
  const senders=api_('get','/senders').senders||[];
  const active=senders.filter(s=>s.active===true);
  if(!p.getProperty('BREVO_SENDER_EMAIL')){
    const preferred=active.find(s=>s.email==='sfauvarque@noovimo.fr')||(active.length===1?active[0]:null);
    if(!preferred){console.log('Expéditeurs actifs : '+active.map(s=>s.email).join(', '));throw Error('Renseigner BREVO_SENDER_EMAIL');}
    p.setProperty('BREVO_SENDER_EMAIL',preferred.email);
  }
  if(!active.some(s=>s.email===sender_().email))throw Error('Expéditeur Brevo non actif');
  const sh=sheet_(),rows=sh.getDataRange().getDisplayValues();
  const idx=rows.findIndex(r=>r[0]==='guide-1');
  if(idx<1)throw Error('Guide 1 absent du catalogue');
  if(!rows[idx][4]){
    const response=UrlFetchApp.fetch(LEGACY_PDF,{muteHttpExceptions:true});
    const blob=response.getBlob(),bytes=blob.getBytes();
    if(response.getResponseCode()!==200||bytes.length!==9115185||String.fromCharCode.apply(null,bytes.slice(0,5))!=='%PDF-')throw Error('Copie du guide 1 non vérifiée');
    const file=DriveApp.createFile(blob.setContentType('application/pdf').setName('Le Petit Sillon - Guide 1 - Travaux.pdf'));
    sh.getRange(idx+1,5,1,2).setValues([[file.getId(),'PRÊT']]);
  }
  const guides=catalog_();
  if(guides.length<2)throw Error('Deux guides attendus');
  guides.forEach(privatePdf_);
  ensureOptions_(guides);
  console.log('Initialisation OK : '+guides.length+' guides, liste et expéditeur vérifiés. Aucun e-mail envoyé.');
}
function verifierConfiguration_(){const all=catalog_();all.forEach(privatePdf_);ensureOptions_(all);console.log('Catalogue vérifié : '+all.length+' guide(s).');}

// V2 — comptage agrégé sans identifiant de visiteur, sans cookies de suivi.
const STATS_TAB='Mesures agrégées', DASH_TAB='Statistiques du Petit Sillon';
function statsPage_(s){
  return typeof s==='string'&&s.length<=150&&(/^\/$/.test(s)||/^\/(?:guides|portraits|jeux|numeros)(?:\/[a-z0-9-]+){0,3}\/$/.test(s))&&!/^\/guides\/recette\//.test(s);
}
function statsExcluded_(email){
  try{
    const sh=SpreadsheetApp.openById(prop_('CATALOGUE_ID')).getSheetByName(STATS_TAB);
    return sh.getRange('F2:F100').getDisplayValues().flat().some(x=>x.trim().toLowerCase()===email);
  }catch(err){console.warn('Statistiques : exclusions indisponibles');return true;}
}
function statsDay_(){
  const d=Utilities.formatDate(new Date(),'Europe/Paris','yyyy-MM-dd');
  return Math.round(Date.parse(d+'T00:00:00Z')/86400000)+25569;
}
function statsAdd_(items){
  // Aucune donnée personnelle dans les mesures. Échec statistique sans impact sur le service.
  let lock;
  try{
    lock=LockService.getScriptLock();if(!lock.tryLock(2000))return;
    const ss=SpreadsheetApp.openById(prop_('CATALOGUE_ID')),sh=ss.getSheetByName(STATS_TAB),dash=ss.getSheetByName(DASH_TAB);
    if(!sh||!dash)return;
    const day=statsDay_(),last=sh.getLastRow(),start=Math.max(2,last-500);
    const rows=last>=start?sh.getRange(start,1,last-start+1,4).getValues():[];
    const fresh=[];
    for(const [event,key] of items){
      if(!['vue','demande','guide_demande','email','contact','lien_pdf','clic_pdf'].includes(event))continue;
      if(event==='vue'?!statsPage_(key):!(/^(guide-\d+|tous)$/.test(key)))continue;
      const idx=rows.findIndex(r=>{const d=r[0];return (typeof d==='number'?d:d instanceof Date?Math.round(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())/86400000)+25569:-1)===day&&r[1]===event&&r[2]===key;});
      if(idx>=0){const count=Number(rows[idx][3])||0;if(count<5000){sh.getRange(start+idx,4).setValue(count+1);rows[idx][3]=count+1;}}
      else {const existing=fresh.find(r=>r[1]===event&&r[2]===key);if(existing)existing[3]++;else fresh.push([day,event,key,1]);}
    }
    if(fresh.length){
      const first=sh.getLastRow()+1,end=first+fresh.length-1;
      if(end>sh.getMaxRows())sh.insertRowsAfter(sh.getMaxRows(),Math.max(500,end-sh.getMaxRows()));
      sh.getRange(first,1,fresh.length,4).setValues(fresh);
      sh.getRange(first,1,fresh.length,1).setNumberFormat('dd/mm/yyyy');
    }
    if(dash.getRange('B3').getValue()==='EN ATTENTE'){
      dash.getRange('B3:B4').setValues([['ACTIF'],[day]]);
      dash.getRange('D3').setValue('Collecte depuis le premier événement enregistré');
    }
    SpreadsheetApp.flush();
  }catch(err){console.warn('Statistiques : événement non enregistré');}
  finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
function statsView_(e){
  const p=e.parameter||{};
  if(e.contentLength<=1024&&p.mode==='stats'&&p.event==='vue'&&statsPage_(p.page))statsAdd_([['vue',p.page]]);
  return ContentService.createTextOutput('OK').setMimeType(ContentService.MimeType.TEXT);
}
function recordPdfClick(guide,exp,sig){
  try{
    if(allowedDownload_({guide:String(guide),exp:String(exp),sig:String(sig)},Date.now())&&catalog_().some(g=>g.id===guide))statsAdd_([['clic_pdf',guide]]);
  }catch(err){console.warn('Statistiques : clic non enregistré');}
}
