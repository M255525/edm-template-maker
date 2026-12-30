/* 電子報／EDM 版型產生器：AI 文案（自備金鑰 BYOK，選用）。
 * 服務商與 callLLM 複製自 行銷內容工具/course-poster-maker/ai.js（源自開店前置清單）。
 * AI 只寫主旨、預覽文字、改寫某一塊內文；不碰日期、費用、網址，回傳經 EDM.sanitizeAi 清理，
 * 改寫結果若出現原文沒有的數字會用 EDM.newNumbers 標出來提醒。
 * 金鑰只存在這台瀏覽器（localStorage edm.ai）。沒有金鑰可以「複製提示詞」貼到任何 AI，再把回覆貼回來。 */
(function(){
'use strict';
var D = window.EDM;
var A = {lsJson:function(k, d){ try{ var v = JSON.parse(localStorage.getItem('edm.' + k)); return v == null ? d : v; }catch(e){ return d; } }};
function geminiModelFix(m){ var r = {'gemini-2.5-flash':'gemini-3.6-flash', 'gemini-2.5-flash-lite':'gemini-3.5-flash-lite', 'gemini-2.5-pro':'gemini-3.8-flash', 'gemini-2.0-flash':'gemini-3.6-flash', 'gemini-2.0-flash-001':'gemini-3.6-flash', 'gemini-2.0-flash-lite':'gemini-3.1-flash-lite', 'gemini-1.5-flash':'gemini-3.6-flash', 'gemini-1.5-pro':'gemini-3.1-pro-preview', 'gemini-3-pro':'gemini-3.1-pro-preview', 'gemini-3-pro-preview':'gemini-3.1-pro-preview', 'gemini-3.5-pro':'gemini-3.1-pro-preview', 'gemini-3.1-flash-lite-preview':'gemini-3.1-flash-lite'}; m = String(m || '').trim().replace(/^models\//, ''); return r[m] || m; }
var PROVIDERS = {
  gemini: {label:'Gemini（Google AI Studio）', vision:true, models:[['gemini-3.6-flash', 'Gemini 3.6 Flash（均衡，推薦）'], ['gemini-3.1-pro-preview', 'Gemini 3.1 Pro 預覽版（最強）'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite（快速省錢）']]},
  openai: {label:'OpenAI', vision:true, url:'https://api.openai.com/v1/chat/completions', models:[['gpt-6.1-terra', 'GPT-6.1 Terra（均衡，推薦）'], ['gpt-6.2-sol', 'GPT-6.2 Sol（較強）'], ['gpt-6-luna', 'GPT-6 Luna（快速省錢）']]},
  claude: {label:'Claude（Anthropic）', vision:true, models:[['claude-sonnet-5-5', 'Claude Sonnet 5.5（均衡，推薦）'], ['claude-opus-5-5', 'Claude Opus 5.5（最強）'], ['claude-haiku-5-5', 'Claude Haiku 5.5（快速省錢）']]},
  openrouter: {label:'OpenRouter', vision:true, url:'https://openrouter.ai/api/v1/chat/completions', models:[['openai/gpt-6-luna', 'OpenAI GPT-6 Luna（推薦）'], ['google/gemini-3.6-flash', 'Google Gemini 3.6 Flash'], ['anthropic/claude-sonnet-5.6', 'Anthropic Claude Sonnet 5.6']]},
  xai: {label:'xAI Grok', vision:true, url:'https://api.x.ai/v1/chat/completions', models:[['grok-4.7', 'Grok 4.7'], ['grok-4.3', 'Grok 4.3（較省錢）']]},
  deepseek: {label:'DeepSeek（只支援文字）', vision:false, url:'https://api.deepseek.com/chat/completions', models:[['deepseek-flash', 'DeepSeek Flash（推薦）'], ['deepseek-v4-pro', 'DeepSeek V4 Pro']]},
  custom: {label:'自訂（OpenAI 相容端點，例如 Ollama、LM Studio）', vision:true, models:[]}
};
function cfg(){ var c = A.lsJson('ai', {}); if(!PROVIDERS[c.provider]) c.provider = 'gemini'; return c; }
function aiModel(c){ c = c || cfg(); return (c.modelCustom || '').trim() || c.model || ((PROVIDERS[c.provider].models[0]) || [''])[0]; }
function customUrl(base){ base = (base || '').trim().replace(/\/+$/, ''); return /\/chat\/completions$/.test(base) ? base : base + '/chat/completions'; }
function ready(){ var c = cfg(); return c.provider === 'custom' ? !!(c.base || '').trim() && !!aiModel(c) : !!c.key; }
function status(){ var c = cfg(); return ready() ? PROVIDERS[c.provider].label.replace(/（.*/, '') + '・' + aiModel(c) : '未設定'; }

async function callLLM(prompt, images, wantJson, onStatus){
  var c = cfg(), provider = c.provider, model = aiModel(c), key = c.key, url, headers, body, extract;
  images = PROVIDERS[provider].vision === false ? [] : (images || []);
  if(provider === 'claude'){
    url = 'https://api.anthropic.com/v1/messages';
    headers = {'content-type':'application/json', 'x-api-key':key, 'anthropic-version':'2023-06-01', 'anthropic-dangerous-direct-browser-access':'true'};
    var content = images.map(function(im){ return {type:'image', source:{type:'base64', media_type:im.mime, data:im.b64}}; });
    content.push({type:'text', text:prompt});
    body = {model:model, max_tokens:4000, messages:[{role:'user', content:content}]};
    extract = function(d){ return (d.content || []).filter(function(b){ return b.type === 'text'; }).map(function(b){ return b.text; }).join(''); };
  } else if(provider !== 'gemini'){
    url = provider === 'custom' ? customUrl(c.base) : PROVIDERS[provider].url;
    headers = {'content-type':'application/json'};
    if(key) headers.authorization = 'Bearer ' + key;
    var msg = images.length ? [{type:'text', text:prompt}].concat(images.map(function(im){ return {type:'image_url', image_url:{url:im.dataUrl}}; })) : prompt;
    body = {model:model, messages:[{role:'user', content:msg}]};
    extract = function(d){ return d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content; };
  } else {
    url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(geminiModelFix(model)) + ':generateContent';
    headers = {'content-type':'application/json', 'x-goog-api-key':key};
    var parts = images.map(function(im){ return {inline_data:{mime_type:im.mime, data:im.b64}}; });
    parts.push({text:prompt});
    body = {contents:[{parts:parts}]};
    if(wantJson) body.generationConfig = {responseMimeType:'application/json'};
    extract = function(d){ var ps = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || []; return ps.map(function(p){ return p.text || ''; }).join(''); };
  }
  for(var attempt = 1; attempt <= 3; attempt++){
    var resp = await fetch(url, {method:'POST', headers:headers, body:JSON.stringify(body), signal:AbortSignal.timeout(150000)});
    var raw = await resp.text();
    if(resp.ok){ var t = extract(JSON.parse(raw)); if(!t) throw new Error('回應中沒有文字內容'); return t; }
    var em = raw.slice(0, 200);
    try{ var e = JSON.parse(raw); em = (e.error && e.error.message) || e.message || em; }catch(x){}
    if({429:1, 500:1, 503:1, 529:1}[resp.status] && attempt < 3){ if(onStatus) onStatus('服務忙碌（' + resp.status + '），' + attempt * 6 + ' 秒後重試…'); await new Promise(function(r){ setTimeout(r, attempt * 6000); }); continue; }
    throw new Error('HTTP ' + resp.status + '：' + em);
  }
}
function parseJson(txt){ var s = txt.indexOf('{'), e = txt.lastIndexOf('}'); if(s < 0 || e < s) throw new Error('AI 回傳的不是 JSON'); return JSON.parse(txt.slice(s, e + 1)); }
function saveCfg(c){ try{ localStorage.setItem('edm.ai', JSON.stringify(c)); }catch(e){} }


var RULE = '你是台灣的電子報行銷文案顧問。一律使用繁體中文（台灣用語），口吻具體、親切、短句；不要浮誇、不要保證效果（不可寫「保證」「穩賺」「100%」），不要用容易被當成垃圾信的字（免費賺、限時搶購、最後機會、點擊領取）。日期、費用、名額、折扣、網址只能用信裡已經寫的，沒寫就不要寫，也不要自己編數字。\n';
function letter(st){ var t = D.plainText(st); return t.length > 3500 ? t.slice(0, 3500) + '…' : t; }
function subjPrompt(st){
  return RULE + '請替下面這封電子報寫：\n1. 5 個主旨，各 28 字以內，重點放前 15 字，風格各不同（直接說好處、提問、數字、急迫但不誇張、個人化可用 {名字}）。\n2. 1 段預覽文字（收件匣主旨後面那行灰字），40～70 字，補充主旨沒說的資訊。\n只輸出 JSON：{"subjects":["","","","",""],"pre":""}\n\n【目前主旨】' + (st.meta.subject || '（未填）') + '\n【信件內容】\n' + letter(st);
}
var TONES = {formal:'正式、專業、有禮', warm:'親切、溫暖、像朋友寫信', lively:'活潑、輕快、有節奏感', short:'精簡，刪到原本一半左右的長度'};
function bodyPrompt(st, text, tone){
  return RULE + '請把下面這段電子報內文改寫成「' + (TONES[tone] || TONES.warm) + '」的語氣。保留原本的事實、數字與連結格式 [文字](網址)、粗體 **文字**、條列「- 」與 {名字}；空一行代表新段落。長度不要超過原文的 1.3 倍。\n只輸出 JSON：{"body":""}\n\n【整封信的背景】主旨：' + (st.meta.subject || '') + '\n【要改寫的內文】\n' + text;
}
async function subjects(st, onStatus){ return D.sanitizeAi(parseJson(await callLLM(subjPrompt(st), null, true, onStatus))); }
async function rewrite(st, text, tone, onStatus){ return D.sanitizeAi(parseJson(await callLLM(bodyPrompt(st, text, tone), null, true, onStatus))); }
function fromText(t){ return D.sanitizeAi(parseJson(String(t || ''))); }

window.EDMAI = {PROVIDERS:PROVIDERS, TONES:TONES, cfg:cfg, saveCfg:saveCfg, aiModel:aiModel, ready:ready, status:status, subjPrompt:subjPrompt, bodyPrompt:bodyPrompt, subjects:subjects, rewrite:rewrite, fromText:fromText};
})();
