"use strict";
const el = id => document.getElementById(id);
const key = "kantan-budget-v1";
const categories = Array.from(el("category").options, option => option.value);
const money = n => "¥" + n.toLocaleString("ja-JP");
const today = new Date();
const localDate = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
let records = [], editing = null, stored = null, blocked = false;
el("date").value = localDate(today);
el("month").value = localDate(today).slice(0,7);
function validDate(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= "1900-01-01" && s <= "9999-12-31" && Number.isFinite(Date.parse(s+"T12:00:00Z")) && new Date(s+"T12:00:00Z").toISOString().slice(0,10) === s;
}
function validate(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.records) || data.records.length > 10000) throw Error("対応するバックアップではありません。");
  const ids = new Set();
  for (const r of data.records) {
    if (!r || typeof r.id !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(r.id) || ids.has(r.id) || !validDate(r.date) || !Number.isInteger(r.amount) || r.amount < 1 || r.amount > 999999999 || !categories.includes(r.category) || typeof r.memo !== "string" || r.memo.length > 100) throw Error("記録の形式が正しくありません。");
    ids.add(r.id);
  }
  return data.records.map(({id,date,amount,category,memo})=>({id,date,amount,category,memo}));
}
function message(s) { el("status").textContent = s; }
try {
  stored = localStorage.getItem(key);
  if (stored) records = validate(JSON.parse(stored));
} catch { blocked = true; message("保存データを読み込めません。元のデータ保護のため書き込みを停止しました。別のブラウザでバックアップを復元するか、ブラウザの保存設定を確認してください。"); }
function commit(next) {
  if (blocked) { message("保存機能を利用できません。ブラウザの保存設定を確認してください。"); return false; }
  try {
    if (localStorage.getItem(key) !== stored) { message("別のタブで更新されています。ページを再読み込みしてから操作してください。"); return false; }
    if (next.length > 10000) throw Error("保存上限は10,000件です。");
    const text = JSON.stringify({version:1,records:next});
    localStorage.setItem(key,text);
    stored=text; records=next; render(); message("保存しました。"); return true;
  } catch (error) { message("保存できませんでした。容量・保存設定を確認してください。"+error.message); return false; }
}
function reset() { editing=null; el("amount").value=""; el("memo").value=""; el("save").textContent="記録を追加"; el("form-title").textContent="記録する"; el("cancel").hidden=true; }
el("form").addEventListener("submit",event=>{
  event.preventDefault();
  const raw=el("amount").value.trim().replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248));
  if (!/^\d+$/.test(raw) || Number(raw)<1 || Number(raw)>999999999 || !validDate(el("date").value)) { message("正しい日付と1〜999,999,999円の整数を入力してください。"); return; }
  const r={id:editing || crypto.randomUUID(),date:el("date").value,amount:Number(raw),category:el("category").value,memo:el("memo").value.trim()};
  const next=editing ? records.map(x=>x.id===editing?r:x) : [...records,r];
  if(commit(next)){el("month").value=r.date.slice(0,7);reset();render();el("amount").focus();}
});
el("cancel").onclick=reset;
el("month").onchange=render;
function button(label, action) { const b=document.createElement("button"); b.textContent=label;b.onclick=action;return b; }
function render() {
  const visible=records.filter(r=>r.date.startsWith(el("month").value+"-")).sort((a,b)=>b.date.localeCompare(a.date));
  const income=visible.filter(r=>r.category==="入金").reduce((s,r)=>s+r.amount,0);
  const expense=visible.filter(r=>r.category!=="入金").reduce((s,r)=>s+r.amount,0);
  el("income").textContent=money(income);el("expense").textContent=money(expense);el("balance").textContent=money(income-expense);
  el("breakdown").replaceChildren();el("records").replaceChildren();
  for(const c of categories.filter(c=>c!=="入金")){
    const sum=visible.filter(r=>r.category===c).reduce((s,r)=>s+r.amount,0);
    if(sum){const line=document.createElement("div");line.className="bar";const name=document.createElement("span"), value=document.createElement("b");name.textContent=c;value.textContent=money(sum);line.append(name,value);el("breakdown").append(line);}
  }
  if(!visible.length)el("records").textContent="この月の記録はまだありません。";
  for(const r of visible){
    const row=document.createElement("article");row.className="entry";
    const amount=document.createElement("strong"),name=document.createElement("span"),note=document.createElement("p");
    amount.textContent=(r.category==="入金"?"+":"−")+money(r.amount);name.textContent=r.category;note.textContent=r.date+"　"+r.memo;row.append(amount,name,note);
    row.append(button("編集",()=>{editing=r.id;for(const id of ["amount","category","date","memo"])el(id).value=r[id];el("cancel").hidden=false;el("save").textContent="変更を保存";el("form-title").textContent="記録を編集";el("form").scrollIntoView();el("amount").focus();}));
    row.append(button("翌月へ複製",()=>{
      const [y,m,d]=r.date.split("-").map(Number);
      if(y===9999 && m===12){message("複製できる日付の範囲を超えます。");return;}
      const date=localDate(new Date(y,m,Math.min(d,new Date(y,m+1,0).getDate())));
      if(confirm(date+" に "+money(r.amount)+" を複製しますか？") && commit([...records,{...r,id:crypto.randomUUID(),date}])){el("month").value=date.slice(0,7);render();}
    }));
    row.append(button("削除",()=>{if(confirm(r.date+" の "+money(r.amount)+" を削除しますか？") && commit(records.filter(x=>x.id!==r.id))){if(editing===r.id)reset();}}));
    el("records").append(row);
  }
}
function csvCell(value) {
  let text = String(value);
  // Prefix potentially executable spreadsheet text before CSV escaping.
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
function exportCsv(rows) {
  const lines = [["日付", "分類", "入金（円）", "支出（円）", "メモ"]];
  for (const record of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
    lines.push([record.date, record.category,
      record.category === "入金" ? record.amount : 0,
      record.category === "入金" ? 0 : record.amount, record.memo]);
  }
  return "\uFEFF" + lines.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
el("csv").onclick = () => {
  if (blocked) { message("記録を読み込めないためCSVを保存できません。"); return; }
  try {
    const blob = new Blob([exportCsv(records)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "kakeibo-all-" + localDate(new Date()) + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message("全期間 " + records.length + "件のCSVダウンロードを開始しました。");
  } catch { message("CSVを保存できませんでした。ブラウザのダウンロード設定を確認してください。"); }
};
el("export").onclick=()=>{
  const blob=new Blob([JSON.stringify({version:1,records},null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="kakeibo-"+localDate(new Date())+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
el("import").onchange=async event=>{
  const file=event.target.files[0];if(!file)return;
  try{
    if(file.size>5000000)throw Error("ファイルは5MB以下にしてください。");
    const data=validate(JSON.parse(await file.text()));
    if(confirm(data.length+"件で全記録を置き換えます。バックアップは保存しましたか？") && commit(data)){reset();message("復元しました。");}
  }catch(error){message("復元できません。"+error.message);}finally{event.target.value="";}
};
el("share").onclick=async()=>{
  if(!/^https?:$/.test(location.protocol)){message("公開後にURLを共有できます。");return;}
  const url=location.origin+location.pathname;
  try{if(navigator.share)await navigator.share({title:"簡単家計簿",url});else{await navigator.clipboard.writeText(url);message("URLをコピーしました。");}}
  catch(error){if(error.name!=="AbortError")message("共有用URL　"+url);}
};
window.addEventListener("storage",event=>{if(event.key===key)message("別タブで記録が更新されました。ページを再読み込みしてください。");});
render();
