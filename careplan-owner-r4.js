/* CAREPLAN R4 UI candidate: requires verified R4 Worker and DB RPCs. */
(()=>{'use strict';
const $=id=>document.getElementById(id), D=()=>window.DPRO;
let organization=null, epoch=0, officeSeq=0, office=null, range=null;
const kinds={initial_interview:'初回面談',home_visit:'訪問',monitoring:'モニタリング',service_meeting:'担当者会議',family_meeting:'家族面談',office:'事業所内対応',other:'その他',certification_deadline:'認定期限',plan_review:'計画見直し'};
const roles={manager:'管理者',chief_care_manager:'主任ケアマネ',care_manager:'ケアマネ',clerk:'事務',viewer:'閲覧'};
const states={active:'利用中',inactive:'停止',leave:'休職',tentative:'仮予定',scheduled:'予定',confirmed:'確定',in_progress:'対応中',completed:'完了',cancelled:'取消',no_show:'不在',planning:'調整中',inviting:'案内中',held:'開催済み',current:'有効',expired:'期限切れ',review_due:'見直し',draft:'下書き',assessment:'アセスメント',service_meeting:'担当者会議',consent_pending:'同意待ち'};
const dayLabels={mon:'月',tue:'火',wed:'水',thu:'木',fri:'金',sat:'土',sun:'日'};
const el=(tag,text,cls)=>{let e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e};
const b=(t,fn)=>{const x=el('button',t,'btn secondary');x.type='button';x.addEventListener('click',fn);return x};
function session(){const t=sessionStorage.getItem(D().ownerTokenKey);if(!t)throw Error('ログインし直してください。');return t}
function code(){return organization?.organization_code||organization?.organizationCode||''}
function mode(){return organization?.environment||''}
async function api(path,options={}){const result=await D().api('/owner/r4/'+path,{timeoutMs:20000,...options,headers:{Authorization:`Bearer ${session()}`}});if(result?.ok!==true)throw Error(result?.message||'処理結果を確認できません。');return result}
function setOrg(o){organization=o;epoch++;officeSeq++;office=null;range=null}
function invalidate(){range=null}
function calendar(from,to,onChange){
 if(!code())return {state:'idle',items:[]};
 const key=from+'|'+to;
 if(range?.key===key)return range;
 const e=epoch, current={key,state:'loading',items:[]};range=current;
 Promise.resolve().then(()=>api('calendar?from='+encodeURIComponent(from)+'&to='+encodeURIComponent(to))).then(r=>{
  if(e!==epoch||range!==current)return;
  if(r.ok!==true||r.from!==from||r.to!==to||!Array.isArray(r.events))throw Error('期間の一致を確認できません。');
  if(r.events.some(x=>typeof x.event_date!=='string'||x.event_date<from||x.event_date>to||!kinds[x.kind]))throw Error('予定データを確認できません。');
  current.items=r.events.map(x=>({date:x.event_date,type:kinds[x.kind],name:x.client_name||'利用者名未設定',clientId:x.client_id,time:x.start_at?new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(x.start_at)):'',status:states[x.status]||x.status,location:[x.staff_name,x.location].filter(Boolean).join(' ／ ')}));current.state='ready';onChange();
 }).catch(err=>{if(e===epoch&&range===current){current.state='error';current.message=err.message;onChange()}});
 return current;
}
function row(container,key,value){const r=el('div',undefined,'cp-r1-setting-row');r.append(el('strong',key),el('span',value==null||value===''?'未設定':String(value)));container.append(r)}
function field(form,label,name,value='',type='text',max){const wrap=el('label',undefined,'field'),title=el('span',label),input=el('input',undefined,'control');input.name=name;input.type=type;input.value=value??'';if(max)input.maxLength=max;wrap.append(title,input);form.append(wrap);return input}
function select(form,label,name,choices,value){const wrap=el('label',undefined,'field'),input=el('select',undefined,'control');input.name=name;for(const [k,v] of Object.entries(choices)){const o=el('option',v);o.value=k;input.append(o)}input.value=String(value);wrap.append(el('span',label),input);form.append(wrap);return input}
function area(form,label,name,value,max){const wrap=el('label',undefined,'field'),input=el('textarea',undefined,'control');input.name=name;input.value=value??'';input.rows=3;input.maxLength=max;wrap.append(el('span',label),input);form.append(wrap);return input}
function values(form){return Object.fromEntries(new FormData(form).entries())}
function writable(){return office?.writeEnabled===true&&office.manager===true&&mode()==='production'&&office.environment==='production'&&office.organizationCode===code()}
function submit(form,text,action){const msg=el('p','','cp-r1-note');msg.setAttribute('role','status');const save=el('button',text,'btn primary');save.type='submit';form.append(save,msg);form.addEventListener('submit',async e=>{e.preventDefault();if(!writable()||save.disabled)return;save.disabled=true;msg.textContent='保存中…';const current=office, generation=epoch;try{await action();if(generation!==epoch||current!==office)return;await loadOffice('保存しました。')}catch(err){if(generation===epoch&&current===office)msg.textContent='保存できません：'+err.message}finally{save.disabled=false;const password=form.querySelector('input[type=password]');if(password)password.value=''}})}
function displayHours(hours){
 if(!hours||typeof hours!=='object'||Array.isArray(hours))return '未設定';
 return Object.entries(dayLabels).map(([k,label])=>{
  if(!Object.hasOwn(hours,k))return label+'曜日：定休日（営業設定なし）';
  const v=hours[k];
  return label+'曜日：'+(Array.isArray(v)&&v.length===2&&v.every(t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t))?v.join('〜'):'要確認');
 }).join('\n');
}
function renderOffice(d){const target=$('cpR1SettingsData'),staff=$('cpR1Staff');target.replaceChildren();staff.replaceChildren();const o=d.office,s=d.settings;
 for(const [k,v] of [['事業所名',o.name],['事業所コード',d.organizationCode],['電話番号',o.phone],['メール',o.email],['郵便番号',o.postalCode],['住所',o.address],['予定単位',s.unit+'分'],['標準時間',s.duration+'分'],['LINE連携承認',typeof s.requireLineLinkApproval==='boolean'?(s.requireLineLinkApproval?'必要':'不要'):null],['家族書類提出',typeof s.allowFamilyUpload==='boolean'?(s.allowFamilyUpload?'許可':'不可'):null],['営業時間',displayHours(s.businessHours)],['臨時休業日',(s.closedDates||[]).join('、')],['公開案内',s.publicNotice]])row(target,k,v);
 if(writable()){
  const details=el('details',undefined,'cp-r1-section');details.append(el('summary','事業所設定を編集'));const f=el('form',undefined,'subform');details.append(f);target.append(details);
  for(const [l,k,max] of [['事業所名','name',100],['略称','shortName',50],['電話番号','phone',40],['メール','email',254],['郵便番号','postalCode',12],['住所','address',300]])field(f,l,k,o[k],k==='email'?'email':'text',max).required=k==='name';
  select(f,'標準予定時間（分）','duration',{30:'30分',60:'60分',90:'90分',120:'120分'},s.duration);
  const validHours=Object.entries(s.businessHours||{}).every(([k,v])=>k in dayLabels&&Array.isArray(v)&&v.length===2&&v.every(t=>typeof t==='string'&&/^([01]\d|2[0-3]):(00|30)$/.test(t)));
  if(!validHours||s.unit!==30){f.replaceChildren(el('p','既存設定に個別仕様があります。変更は保留します。'));}else{
   for(const [k,l] of Object.entries(dayLabels)){const box=el('div',undefined,'cp-r1-setting-row');const enabled=el('input');enabled.type='checkbox';enabled.name=k+'_enabled';enabled.checked=Array.isArray(s.businessHours?.[k]);const lab=el('label',l+'曜日 営業');lab.prepend(enabled);box.append(lab);const times=el('div');for(let i=0;i<2;i++){const inp=el('input',undefined,'control');inp.type='time';inp.step=1800;inp.name=k+'_'+i;inp.value=s.businessHours?.[k]?.[i]||(i?'18:00':'09:00');times.append(inp)}box.append(times);f.append(box)}
   area(f,'臨時休業日（1行にYYYY-MM-DD）','closedDates',(s.closedDates||[]).join('\n'),5000);area(f,'公開案内','publicNotice',s.publicNotice,2000);
   submit(f,'事業所設定を保存',async()=>{const v=values(f),hours={};for(const k of Object.keys(dayLabels)){if(v[k+'_enabled'])hours[k]=[v[k+'_0'],v[k+'_1']];delete v[k+'_enabled'];delete v[k+'_0'];delete v[k+'_1']}v.businessHours=hours;v.closedDates=[...new Set(v.closedDates.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];await api('settings',{method:'POST',body:JSON.stringify({expectedOrg:o.updatedAt,expectedSettings:s.updatedAt,data:v})})})
  }
 }
 for(const p of d.staff){const card=el('article',undefined,'cp-r1-event');card.append(el('strong',p.name+' ／ '+p.code),el('small',(roles[p.role]||p.role)+' ／ '+(states[p.status]||p.status)));if(writable()&&p.role==='care_manager')staffForm(card,p);staff.append(card)}
 if(!d.staff.length)staff.append(el('p','職員は登録されていません。'));
 if(writable())staffForm(staff,null);
}
function staffForm(parent,p){const d=el('details',undefined,'cp-r1-section'),f=el('form',undefined,'subform');d.append(el('summary',p?'職員情報を編集':'ケアマネを新規登録'),f);parent.append(d);
 if(!p)field(f,'職員コード','code','','text',40).required=true;
 field(f,'氏名','name',p?.name,'text',100).required=true;field(f,'氏名カナ','kana',p?.kana,'text',100);field(f,'資格','qualification',p?.qualification,'text',100);
 if(p)select(f,'利用状態','status',{active:'利用中',inactive:'利用停止',leave:'休職'},p.status);else{const a=field(f,'初期管理コード（英数字を含む12〜64文字）','accessCode','','password',64);a.required=true;a.minLength=12;a.autocomplete='new-password';}
 submit(f,p?'職員情報を保存':'職員を登録',async()=>{const data=values(f);if(!p)data.status='active';if(p&&data.status!=='active'&&!confirm('担当引継ぎと利用停止を確認しますか？'))throw Error('取消しました。');await api('staff',{method:'POST',body:JSON.stringify({staffId:p?.id??null,expected:p?.updatedAt??null,data})})});
}
async function loadOffice(message=''){const seq=++officeSeq,e=epoch,status=$('cpR1SettingsStatus'),target=$('cpR1SettingsData'),staff=$('cpR1Staff');if(!status||!target||!staff)return;office=null;target.replaceChildren();staff.replaceChildren();status.textContent='認証済みAPIから取得中…';try{const d=await api('office');if(seq!==officeSeq||e!==epoch)return;if(d.ok!==true||d.organizationCode!==code()||d.environment!==mode()||!d.office||!d.settings||!Array.isArray(d.staff))throw Error('事業所・設定の一致を確認できません。');office=d;renderOffice(d);status.textContent=(message?message+' ／ ':'')+(writable()?'認証済み・管理者のみ保存可能':'参照専用：公開DEMO・契約前は保存不可');}catch(err){if(seq===officeSeq&&e===epoch){office=null;target.replaceChildren();staff.replaceChildren();status.textContent=(message?'保存応答は成功しましたが、再取得に失敗しました。再読込してください。 ／ ':'')+'取得できません：'+err.message;}}}
window.CAREPLAN_R4={setOrg,invalidate,calendar,loadOffice};
})();
