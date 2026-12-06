// Ficha de Vampiro: A Idade das Trevas — HTML interativo + exportação em imagem
const SH_CSS=`
.sh{width:820px;box-sizing:border-box;background:#fff;color:#111;font:13px Georgia,"Times New Roman",serif;padding:30px 40px 30px;position:relative;border:10px solid #8c8c8c;box-shadow:inset 0 0 0 3px #fff,inset 0 0 0 5px #1a1a1a}
.sh *{box-sizing:border-box}
.sh-cn{position:absolute;font-size:38px;line-height:1;color:#777}
.sh-side{position:absolute;right:16px;top:70px;writing-mode:vertical-rl;font-size:7.5px;line-height:1.35;color:#222}
.sh-title{width:310px;margin:0 auto 16px;background:#1a1a1a;color:#fff;text-align:center;border-radius:6px 6px 22px 22px;padding:8px 10px 10px}
.sh-title b{display:block;font:400 42px/1 Georgia,serif;font-variant:small-caps;letter-spacing:2px}
.sh-title span{font-size:17px;font-variant:small-caps;letter-spacing:2px}
.sh-c3{display:grid;grid-template-columns:repeat(3,1fr);gap:0 24px}
.sh-inf{display:flex;align-items:flex-end;gap:5px;min-height:22px}.sh-inf label{font-variant:small-caps;font-weight:700;font-size:14px;white-space:nowrap}
.sh-sec,.sh-h2{display:flex;align-items:center;gap:10px;font-variant:small-caps;letter-spacing:2px}
.sh-sec{font-size:23px;margin:12px 0 6px}.sh-h2{font-size:15px;margin:8px 0 6px;letter-spacing:1px}
.sh-sec:before,.sh-sec:after,.sh-h2:before,.sh-h2:after{content:"";flex:1;height:4px;border-top:1px solid #222;border-bottom:1px solid #222}
.sh-h{text-align:center;font-variant:small-caps;font-size:15px;margin:3px 0}
.sh-r{display:flex;align-items:flex-end;gap:3px;min-height:20px}.sh-n{white-space:nowrap}
.sh-ln{flex:1;border-bottom:1px solid #777;margin-bottom:4px;min-width:6px}
.sh-ds{display:inline-flex;gap:2px;margin-bottom:3px}
.sh-d{display:inline-block;width:11px;height:11px;border:1.4px solid #222;border-radius:50%;cursor:pointer}.sh-d.on{background:#111}
.sh-bx{display:inline-block;width:13px;height:13px;border:1.4px solid #222;margin:1px;cursor:pointer}.sh-bx.on{background:#111}
.sh-ro .sh-d,.sh-ro .sh-bx{cursor:default}
.sh-sub{font-size:12px;margin:-2px 0 0}
.sh input,.sh textarea{background:transparent;color:#111;border:0;border-bottom:1px solid #666;border-radius:0;padding:0 2px;font:inherit;outline:none;width:100%;min-width:0}
.sh textarea{border:1px solid #bbb;height:150px;resize:none;padding:4px;line-height:1.4}
.sh-v{display:block;flex:1;min-width:0;border-bottom:1px solid #666;min-height:17px;padding:0 2px;white-space:pre-wrap}
.sh-nm{flex:1}.sh-q{min-height:23px;display:flex;align-items:flex-end}
.sh-ctr{display:flex;justify-content:center;margin:6px 0 2px;gap:3px}
.sh-sg{display:grid;grid-template-columns:repeat(10,1fr);justify-items:center}
.sh-pt{display:flex;align-items:flex-end;gap:5px;margin-top:6px;font-size:12px}
.sh-vr{display:flex;align-items:center;gap:6px;padding:4px 0;font-size:14px}.sh-vr span:first-child{flex:1}.sh-vr .pn{width:24px;text-align:right;font-size:12px}
.sh-ta{border:1px solid #bbb;min-height:150px;padding:4px;white-space:pre-wrap;line-height:1.4}
`;
const shE=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const SH={
 A1:[['Força','forca'],['Destreza','destreza'],['Vigor','vigor']],A2:[['Carisma','carisma'],['Manipulação','manip'],['Aparência','aparencia']],A3:[['Percepção','percep'],['Inteligência','intel'],['Raciocínio','racioc']],
 TAL:[['Prontidão','prontidao'],['Esportes','esportes'],['Briga','briga'],['Esquiva','esquiva'],['Empatia','empatia'],['Expressão','expressao'],['Intimidação','intim'],['Crime','crime'],['Liderança','lider'],['Lábia','labia']],
 PER:[['Empatia c/ Animais','empanim'],['Arqueirismo','arq'],['Artesanato','artes'],['Etiqueta','etiq'],['Herborismo','herb'],['Armas Brancas','armas'],['Música','musica'],['Cavalgar','cav'],['Furtividade','furt'],['Sobrevivência','sobrev']],
 CON:[['Instrução','instr'],['Sabedoria Popular','sabpop'],['Investigação','invest'],['Direito','direito'],['Lingüística','ling'],['Medicina','medic'],['Ocultismo','ocult'],['Política','polit'],['Ciência','cienc'],['Senescalia','senesc']],
 INFO:[['nome','Nome'],['natureza','Natureza'],['geracao','Geração'],['jogador','Jogador'],['comport','Comportamento'],['refugio','Refúgio'],['cronica','Crônica'],['cla','Clã'],['conceito','Conceito']],
 VIT:[['Escoriado',''],['Machucado','-1'],['Ferido','-1'],['Ferido gravemente','-2'],['Espancado','-2'],['Aleijado','-5'],['Incapacitado','']]
};
function sheetHTML(d,ro){
 const dv=(k,n,min)=>d[k]==null?min:Math.max(min,Math.min(n,+d[k]||0));
 const dots=(k,n,min=0)=>{const v=dv(k,n,min);return `<span class="sh-ds" data-k="${k}" data-n="${n}" data-min="${min}">${Array.from({length:n},(_,i)=>`<i class="sh-d${i<v?' on':''}"></i>`).join('')}</span>`};
 const bx=k=>`<b class="sh-bx${d[k]?' on':''}" data-k="${k}"></b>`;
 const fld=(f,c='')=>ro?`<span class="sh-v ${c}">${shE(d[f])}</span>`:`<input class="${c}" data-f="${f}" value="${shE(d[f])}"/>`;
 const row=(l,k,n=8,min=0)=>`<div class="sh-r"><span class="sh-n">${l}</span><span class="sh-ln"></span>${dots(k,n,min)}</div>`;
 const nrow=i=>`<div class="sh-r">${fld('dn'+i,'sh-nm')}${dots('dd'+i,8)}</div>`;
 const col=(h,body)=>`<div><div class="sh-h">${h}</div>${body}</div>`;
 const R7=[0,1,2,3,4,5,6];
 return `<div class="sh${ro?' sh-ro':''}"><span class="sh-cn" style="left:10px;top:4px">❦</span><span class="sh-cn" style="right:10px;top:4px;transform:scaleX(-1)">❦</span><span class="sh-cn" style="left:10px;bottom:4px;transform:scaleY(-1)">❦</span><span class="sh-cn" style="right:10px;bottom:4px;transform:scale(-1,-1)">❦</span>
<div class="sh-side">Ancião: Geração Inicial: 10ª Atributos:10/7/5 Habilidades:20/12/8 - Disciplinas:10 Antecedentes:15 - Virtudes:7 Pontos de Bônus:20 (7/5/2/1)<br/>Neófito: Atributos:7/5/3 Habilidades:13/9/5 - Disciplinas:4 Antecedentes:5 - Virtudes:7 Pontos de Bônus:15 (7/5/2/1)</div>
<div class="sh-title"><b>Vampiro:</b><span>A Idade das Trevas</span></div>
<div class="sh-c3">${SH.INFO.map(([k,l])=>`<div class="sh-inf"><label>${l}:</label>${fld('i_'+k)}</div>`).join('')}</div>
<div class="sh-sec"><span>Atributos</span></div>
<div class="sh-c3">${col('Físicos',SH.A1.map(([l,k])=>row(l,'a_'+k,8,1)).join(''))}${col('Sociais',SH.A2.map(([l,k])=>row(l,'a_'+k,8,1)).join(''))}${col('Mentais',SH.A3.map(([l,k])=>row(l,'a_'+k,8,1)).join(''))}</div>
<div class="sh-sec"><span>Habilidades</span></div>
<div class="sh-c3">${col('Talentos',SH.TAL.map(([l,k])=>row(l,'h_'+k)).join(''))}${col('Perícias',SH.PER.map(([l,k])=>row(l,'h_'+k)).join(''))}${col('Conhecimentos',SH.CON.map(([l,k])=>row(l,'h_'+k)).join(''))}</div>
<div class="sh-sec"><span>Vantagens</span></div>
<div class="sh-c3">${col('Disciplinas',R7.map(nrow).join(''))}${col('Antecedentes',R7.map(i=>`<div class="sh-r">${fld('an'+i,'sh-nm')}${dots('ad'+i,8)}</div>`).join(''))}
${col('Virtudes',`<div class="sh-r" style="margin-top:6px"><span class="sh-n">Consciência/</span>${fld('v_c1','sh-nm')}${dots('v_c',5,1)}</div><div class="sh-sub">Convicção</div>
<div class="sh-r" style="margin-top:22px"><span class="sh-n">Autocontrole/</span>${fld('v_a1','sh-nm')}${dots('v_a',5,1)}</div><div class="sh-sub">Instinto</div>
<div class="sh-r" style="margin-top:26px"><span class="sh-n">Coragem</span><span class="sh-ln"></span>${dots('v_co',5,1)}</div>`)}</div>
<div class="sh-c3" style="margin-top:10px">
<div><div class="sh-h2"><span>Qualidades/Defeitos</span></div>${Array.from({length:12},(_,i)=>`<div class="sh-q">${fld('q'+i)}</div>`).join('')}</div>
<div><div class="sh-h2"><span>Caminho</span></div><div class="sh-q">${fld('caminho_n')}</div><div class="sh-ctr">${dots('caminho',10,0)}</div>
<div class="sh-h2"><span>Força de Vontade</span></div><div class="sh-ctr">${dots('fv',10,0)}</div><div class="sh-sg">${Array.from({length:10},(_,i)=>bx('fvb'+i)).join('')}</div>
<div class="sh-h2"><span>Pontos de Sangue</span></div><div class="sh-sg">${Array.from({length:40},(_,i)=>bx('sg'+i)).join('')}</div>
<div class="sh-pt"><span>Pontos por Turno:</span>${fld('ppt')}</div></div>
<div><div class="sh-h2"><span>Vitalidade</span></div>${SH.VIT.map(([l,p],i)=>`<div class="sh-vr"><span>${l}</span><span class="pn">${p}</span>${bx('vit'+i)}</div>`).join('')}
<div class="sh-h2"><span>Fraqueza</span></div>${ro?`<div class="sh-ta">${shE(d.fraqueza)}</div>`:`<textarea data-f="fraqueza">${shE(d.fraqueza)}</textarea>`}</div></div></div>`;
}
// imagem estática da ficha (somente leitura) para compartilhar no chat
async function sheetImg(d){
 const host=document.createElement('div');host.style.cssText='position:fixed;left:-9999px;top:0';host.innerHTML=sheetHTML(d,true);document.body.appendChild(host);
 const el=host.firstElementChild,W=el.offsetWidth,H=el.offsetHeight,xml=new XMLSerializer().serializeToString(el);host.remove();
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="${W}" height="${H}"><div xmlns="http://www.w3.org/1999/xhtml"><style><![CDATA[${SH_CSS}]]></style>${xml}</div></foreignObject></svg>`;
 const im=new Image();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await im.decode();
 const sc=Math.min(2,1500/W),c=document.createElement('canvas');c.width=Math.round(W*sc);c.height=Math.round(H*sc);
 const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);
 return c.toDataURL('image/jpeg',0.92);
}
document.head.appendChild(Object.assign(document.createElement('style'),{textContent:SH_CSS}));
