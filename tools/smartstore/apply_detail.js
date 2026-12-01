window.__CH={hongdae:[13913551732,13913551762,13913551450,13913551820,13913551852,13913551881],yeonnam:[13913551910,13913551987,13913552032,13913552073,13913552099,13913552178],yeontral:[13913552234,13913552325,13913552364,13913552429,13913552460,13913552491]};
window.__ORI={hongdae:[13851648152,13851648194,13851647870,13851648237,13851648271,13851648300],yeonnam:[13851648345,13851648405,13851648450,13851648490,13851648515,13851648594],yeontral:[13851648678,13851648724,13851648767,13851648829,13851648862,13851648894]};
window.__buildDoc=function(b){
 const uid=()=> 'SE-'+crypto.randomUUID();
 const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const comps=[],html=[];
 const img=(k)=>{const u=window.__up[k];const path=u.imageUrl.replace(/^https?:\/\/[^/]+/,'');const id=uid();const h=Math.round(u.height*848/u.width);
  comps.push({"@ctype":"image",id,layout:"default",src:"https://shop-phinf.pstatic.net"+path+"?type=w860",internalResource:true,represent:false,path,domain:"https://shop-phinf.pstatic.net",fileSize:u.fileSize,width:848,widthPercentage:0,height:h,originalWidth:u.width,originalHeight:u.height,fileName:u.fileName,format:"normal",displayFormat:"normal",origin:{"@ctype":"imageOrigin",srcFrom:"local"},contentMode:"fit",ai:false});
  html.push(`<div class="se-component se-image se-l-default" id="${id}"><div class="se-component-content se-component-content-fit"><div class="se-section se-section-image se-l-default se-section-align-"><div class="se-module se-module-image" style=""><a class="se-module-image-link __se_image_link __se_link" style="" onclick="return false;" data-linktype="img" data-linkdata="{&quot;id&quot;:&quot;${id}&quot;,&quot;src&quot;:&quot;{@IMAGE_ORIGINAL_SRC|${id}}&quot;,&quot;originalWidth&quot;:&quot;${u.width}&quot;,&quot;originalHeight&quot;:&quot;${u.height}&quot;,&quot;linkUse&quot;:&quot;false&quot;,&quot;link&quot;:&quot;&quot;,&quot;fileSize&quot;:&quot;${u.fileSize}&quot;}"><img src="{@IMAGE_SRC|${id}}" alt="" class="se-image-resource"></a></div></div></div></div>`);};
 // paragraphs: array of arrays of [text, url?, bold?, size?]
 const text=(paras,align='center')=>{const id=uid();const value=[];const ph=[];
  for(const p of paras){const pid=uid();const nodes=[];const nh=[];
   for(const [t,url,bold,fs] of p){const nid=uid();const node={"@ctype":"textNode",id:nid,value:t};const st={"@ctype":"nodeStyle"};if(bold)st.bold=true;if(fs)st.fontSizeCode=fs;if(url)st.fontColor="#e0185e";if(bold||fs||url)node.style=st;if(url)node.link={"@ctype":"urlLink",url};nodes.push(node);
    const span=`<span style="${url?'color:#e0185e;':''}" class="se-fs-${fs||''} se-ff-   " id="${nid}">${bold?'<b>':''}${esc(t)}${bold?'</b>':''}</span>`;
    nh.push(url?`<a href="${url}" class="se-link" target="_blank">${span}</a>`:span);}
   value.push({"@ctype":"paragraph",id:pid,nodes,style:{"@ctype":"paragraphStyle",align}});
   ph.push(`<p class="se-text-paragraph se-text-paragraph-align-${align} " style="" id="${pid}">${nh.join('')}</p>`);}
  comps.push({"@ctype":"text",id,layout:"default",value});
  html.push(`<div class="se-component se-text se-l-default" id="${id}"><div class="se-component-content"><div class="se-section se-section-text se-l-default"><div class="se-module se-module-text"><!-- SE-TEXT { -->${ph.join('\n')}<!-- } SE-TEXT --></div></div></div></div>`);};
 const L=window.__CH[b].map(n=>'https://smartstore.naver.com/playn_/products/'+n);
 const BN={hongdae:'홍대루프탑점',yeonnam:'연남루프탑점',yeontral:'연트럴파크점'}[b];
 const links=()=>text([[[`플레이앤 ${BN} 바로 예약하기`,null,true,'fs24']],[['날짜가 평일인지 주말·공휴일인지 보고 골라 주세요',null,false,'fs15']],[['']],
  [['주간 11:00~17:30',null,true,'fs19']],[['평일 예약 →',L[0],true,'fs19'],['     '],['주말·공휴일 예약 →',L[1],true,'fs19']],[['']],
  [['나이트 19:00~다음 날 09:30',null,true,'fs19']],[['평일 예약 →',L[2],true,'fs19'],['     '],['주말·공휴일 예약 →',L[3],true,'fs19']],[['']],
  [['통대관 12:00~다음 날 10:00',null,true,'fs19']],[['평일 예약 →',L[4],true,'fs19'],['     '],['주말·공휴일 예약 →',L[5],true,'fs19']],[['']],
  [['금요일 나이트·통대관과 연휴 전날은 주말·공휴일 상품에 있어요',null,false,'fs13']],[['']]]);
 img(b+'_main');img(b+'_space');img(b+'_book');links();img(b+'_visit');img(b+'_info');links();
 const area={hongdae:'홍대입구역 1번 출구',yeonnam:'홍대입구역 3번 출구',yeontral:'홍대입구역 3번 출구 연트럴파크'}[b];
 text([[[`플레이앤 ${BN}은 ${area} 근처 게임파티룸이에요. 게이밍 PC와 더블 모니터, 플스·스위치 콘솔, 노래방, 빔프로젝터, 루프탑 바베큐를 한 공간에서 써요. 생일파티, 친구 모임, 동아리·회사 단체모임, 연말파티와 송년회 대관에 맞춰 주간·나이트·통대관 패키지가 있어요. 셀프 체크인이라 입실 전에 링크로 확인하면 비밀번호가 와요. 세금계산서 발행 가능.`,null,false,'fs13']]],'left');
 const doc={documentId:"",document:{version:"2.9.0",theme:"default",language:"ko-KR",id:"",components:comps}};
 const fullHtml=`<div class="se-viewer se-theme-default" lang="ko-KR">\n<!-- SE_DOC_HEADER_START -->\n<!--@CONTENTS_HEADER-->\n<!-- SE_DOC_HEADER_END -->\n<div class="se-main-container">\n${html.join('\n')}\n</div>\n<!-- SE_DOC_FOOTER_START -->\n<!--@CONTENTS_FOOTER-->\n<!-- SE_DOC_FOOTER_END -->\n</div>`;
 return JSON.stringify({summary:"",json:JSON.stringify(doc),html:fullHtml});
};
window.__applyDetail=async function(origin,b){
 const j=await (await fetch('/api/products/'+origin,{credentials:'include',headers:{Accept:'application/json'}})).json();
 const p=j.product; p.detailContent={...p.detailContent,productDetailInfoContent:window.__buildDoc(b)};
 const body={product:p,singleChannelProducts:j.singleChannelProducts,productCreateType:j.productCreateType,productFormType:j.productFormType};
 const r=await fetch('/api/products',{method:'PATCH',credentials:'include',headers:{'Content-Type':'application/json;charset=UTF-8',Accept:'application/json'},body:JSON.stringify(body)});
 return r.status+' '+(await r.text()).slice(0,300);
};
return 'ok';
