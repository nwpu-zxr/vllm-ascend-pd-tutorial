/* DCP position mappings and whole-kernel-block Pull pairs, no PCP. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id),P=[7,12,3,18],D=[9,5,14,6],K=4;
  const colors=['#dcecff','#dff2e8','#fbeacd','#ebe3fa'];
  const list=x=>'['+x.join(', ')+']';
  function locate(t,C,I,B,table){
    const stripe=Math.floor(t/I),rank=stripe%C,u=Math.floor(stripe/C)*I+t%I;
    const page=Math.floor(u/B),offset=u%B,scale=B/K,kernel=table[page]*scale+Math.floor(offset/K);
    return {rank,u,page,offset,kernel,slot:kernel*K+u%K};
  }
  function table(rows,headers){return '<table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';}
  $('cp-token').innerHTML=Array.from({length:32},(_,t)=>`<option value="${t}" ${t===13?'selected':''}>${t}</option>`).join('');
  function renderLayout(){
    const C=Number($('cp-layout-c').value),I=Number($('cp-layout-i').value),t=Number($('cp-token').value);
    const mappings=Array.from({length:32},(_,t)=>({t,...locate(t,C,I,8,P)}));
    $('cp-token-strip').innerHTML=mappings.map(m=>`<button type="button" data-token="${m.t}" class="cp-token ${m.t===t?'picked':''}" style="background:${colors[m.rank]}" aria-label="token ${m.t}，DCP rank ${m.rank}">t${m.t}<small>R${m.rank}</small></button>`).join('');
    $('cp-local-rows').innerHTML=Array.from({length:C},(_,rank)=>`<div class="cp-rank-line"><b>rank ${rank}</b><div class="cp-slots">${mappings.filter(m=>m.rank===rank).map(m=>`<span class="${m.t===t?'picked':''}" style="background:${colors[rank]}" title="kernel ${m.kernel}，slot ${m.slot}">t${m.t}<small>u=${m.u}</small></span>`).join('')}</div></div>`).join('');
    const m=mappings[t];
    $('cp-slot-detail').innerHTML=`<code>t=${t} → stripe=${Math.floor(t/I)} → owner=${m.rank} → 本地 u=${m.u}</code><code>Virtual Block=floor(${t}/(8×${C}))=${Math.floor(t/(8*C))}；page=${m.page}；block_table[${m.page}]=${P[m.page]}</code><code>kernel_id=${P[m.page]}×2+floor(${m.offset}/4)=${m.kernel}；slot=${m.kernel}×4+${m.u%4}=${m.slot}</code>`;
    $('cp-slot-detail').dataset.example=JSON.stringify({C,I,B:8,K,table:P,mappings});
    $('cp-slot-rule').textContent=`页表 ${list(P)}；上方为全局 token 顺序，下方为各 rank 的本地存储。`+(C===1?' DCP=1 时，全部 token 在单个 rank 上连续存储。':I<K?' I=1 可用于 slot mapping，但与 K=4 不对齐，无法直接按整块 Pull 规则传输。':' 每个 stripe 由完整 kernel block 组成，可按全局 token 位置配对。');
  }
  function pairs(x){
    const {pc,dc,pi,di,pb,db,dr,computed,end}=x;
    const error=pi<=0||pi%K||pb%pi||di<=0||di%K||db%di;
    if(error)return {...x,error:'interleave 必须为 K=4 的正整数倍，且能整除对应 scheduler page。',rows:[]};
    const start=Math.floor(computed/K)*K,rows=[];
    if(end>computed)for(let t=start;t<end;t+=K){
      const d=locate(t,dc,di,db,D);if(d.rank!==dr)continue;
      rows.push({t,p:locate(t,pc,pi,pb,P),d});
    }
    const full=D.slice(),pending=full.slice(Math.floor(computed/(db*dc)));
    return {...x,start,rows,full,pending,pTable:P,pScale:pb/K,dScale:db/K};
  }
  function renderPairs(prefix,x){
    const out=$(prefix+'-rows');out.dataset.example=JSON.stringify(x);
    $(prefix+'-tables').innerHTML=`<span>P 页表：<code>${list(P)}</code></span><span>D 完整表：<code>${list(D)}</code></span>`+(x.pending?`<span>D 待填后缀：<code>${list(x.pending)}</code></span>`:'');
    if(x.error){out.innerHTML='';return;}
    out.innerHTML=x.rows.length?table(x.rows.map(({t,p,d})=>[
      `[${t}, ${t+K})`,
      `P${p.rank} · u=${p.u}<br>page ${p.page} → b=${P[p.page]}<br><b>kernel ${p.kernel}</b>`,
      `D${x.dr} · u=${d.u}<br>page ${d.page} → b=${D[d.page]}<br><b>kernel ${d.kernel}</b>`,
      t<x.computed?`包含已计算的 [${t},${x.computed})`:t+K>x.end?`有效部分 [${t},${x.end})`:'完整有效块'
    ]),['全局 token 区间','P：源 rank / 本地位置 / 块','D：本地位置 / 目标块','边界']):'<p class="cp-empty">此 D rank 在当前区间没有需要拉取的块。</p>';
  }
  function renderPull(reset=false){
    const [pc,dc]=$('cp-pull-case').value.split('-').map(Number);
    if(reset)$('cp-pull-rank').innerHTML=Array.from({length:dc},(_,r)=>`<option>${r}</option>`).join('');
    const x=pairs({pc,dc,pi:pc===1?8:4,di:dc===1?8:4,pb:8,db:8,dr:Number($('cp-pull-rank').value),computed:0,end:16});
    $('cp-pull-bands').innerHTML=['P','D'].map(side=>{
      const C=side==='P'?pc:dc,I=side==='P'?x.pi:x.di;
      return `<div class="cp-band"><b>${side} 的 owner</b><div>${[0,4,8,12].map(t=>{const r=Math.floor(t/I)%C;return `<span style="background:${colors[r]}">t${t}…${t+3}<small>${side}${r}</small></span>`;}).join('')}</div></div>`;
    }).join('');
    renderPairs('cp-pull',x);
    const buckets=new Map();for(const row of x.rows){if(!buckets.has(row.p.rank))buckets.set(row.p.rank,[]);buckets.get(row.p.rank).push(row);}
    $('cp-pull-buckets').innerHTML=[...buckets].map(([rank,rows])=>`<div><b>从 P${rank} READ → D${x.dr}</b><code>P kernel ${list(rows.map(r=>r.p.kernel))}<br>D kernel ${list(rows.map(r=>r.d.kernel))}</code></div>`).join('');
  }
  function renderBoundary(){
    const x=pairs({pc:2,dc:2,pi:Number($('cp-bound-i').value),di:4,pb:8,db:4,dr:Number($('cp-bound-rank').value),computed:Number($('cp-computed').value),end:Number($('cp-end').value)});
    renderPairs('cp-bound',x);
    $('cp-bound-status').classList.toggle('invalid',Boolean(x.error));
    $('cp-bound-status').textContent=x.error?`无法直接整块拉取：${x.error}`:x.computed>=x.end?'已计算范围覆盖交接终点，无需拉取 KV。':`按 [${x.start}, ${x.end}) 枚举 kernel block 起点，再筛选 D${x.dr} 的 stripe；实际待接续 token 为 [${x.computed}, ${x.end})。`;
    const first=x.rows[0];
    $('cp-bound-detail').innerHTML=x.error?'<code>I_P=1 小于 K=4：单个 P kernel block 中的 token 并不连续，不能套用整块复制。</code>':first?`<code>以 t=${first.t} 为例：P stripe=floor(${first.t}/${x.pi})=${Math.floor(first.t/x.pi)}，owner=${first.p.rank}，u_P=${first.p.u}</code><code>D u=${first.d.u} → 绝对 page=${first.d.page} → 完整表[${first.d.page}]=${D[first.d.page]} → kernel ${first.d.kernel}</code>`:'<code>没有传输项：已计算范围覆盖交接终点，或本 rank 不拥有剩余 stripe。</code>';
  }
  for(const id of ['cp-layout-c','cp-layout-i','cp-token'])$(id).addEventListener('change',renderLayout);
  $('cp-token-strip').addEventListener('click',e=>{const b=e.target.closest('[data-token]');if(b){$('cp-token').value=b.dataset.token;renderLayout();}});
  $('cp-pull-case').addEventListener('change',()=>renderPull(true));$('cp-pull-rank').addEventListener('change',()=>renderPull());
  for(const id of ['cp-bound-i','cp-bound-rank','cp-computed','cp-end'])$(id).addEventListener('change',renderBoundary);
  renderLayout();renderPull(true);renderBoundary();
})();
