/* VietStock Lab MVP. All user data is local to this browser. */
const KEY='vietstocklab_v02';
const $=id=>document.getElementById(id);const fmt=(n,d=0)=>Number.isFinite(+n)?(+n).toLocaleString('vi-VN',{maximumFractionDigits:d,minimumFractionDigits:d}):'—';const pct=(n)=>`${n>=0?'+':''}${fmt(n,2)}%`;const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const sampleDhc=[
// Chỉ gồm các phiên đã được người dùng cung cấp; không tự bịa dữ liệu các phiên còn thiếu.
['2026-10-09',39.20,39.20,36.50,36.50,1611500],
['2026-10-12',36.20,37.25,35.05,36.55,665800],
['2026-10-13',36.95,37.40,35.90,36.80,957600]
].map(x=>({date:x[0],open:x[1],high:x[2],low:x[3],close:x[4],volume:x[5],source:'Người dùng cung cấp'}));
function initial(){return {intraday:{},stocks:[{symbol:'DHC',name:'Đông Hải Bến Tre',exchange:'HOSE'},{symbol:'PC1',name:'Tập đoàn PC1',exchange:'HOSE'},{symbol:'VIX',name:'Chứng khoán VIX',exchange:'HOSE'}], candles:{DHC:sampleDhc,PC1:[],VIX:[]},positions:{DHC:{qty:1500,cost:33.5,note:'Trung hạn · giá vốn xấp xỉ 33.x'}},alerts:[{id:1,symbol:'DHC',type:'above',price:39.5,note:'Vùng đỉnh dài hạn theo biểu đồ đã điều chỉnh',active:true},{id:2,symbol:'DHC',type:'below',price:37.6,note:'Theo dõi nếu thủng MA10/vùng hỗ trợ',active:true}],logs:[{date:new Date().toLocaleString('vi-VN'),text:'Khởi tạo bản thử nghiệm với 3 phiên DHC do người dùng cung cấp; cần nhập thêm lịch sử đã xác minh.'}],settings:{riskPct:2,sensitivity:'normal',investorName:'',budget:0,apiEndpoint:''},manualMode:true}}
function load(){try{let x=JSON.parse(localStorage.getItem(KEY));if(x&&x.stocks){if(!x.intraday)x.intraday={};if(!Array.isArray(x.validationSymbols))x.validationSymbols=[];if(!x.validationExchanges)x.validationExchanges={};if(!Array.isArray(x.validationSnapshots))x.validationSnapshots=[];if(!Array.isArray(x.wyckoffEvents))x.wyckoffEvents=[];return x}return initial()}catch{return initial()}}let state=load();if(!state.stocks.some(s=>s.symbol==='VNINDEX'))state.stocks.unshift({symbol:'VNINDEX',name:'VN-Index',exchange:'INDEX'});if(!state.candles.VNINDEX)state.candles.VNINDEX=[];if(!Array.isArray(state.validationSymbols))state.validationSymbols=[];if(!state.validationExchanges)state.validationExchanges={};if(!Array.isArray(state.validationSnapshots))state.validationSnapshots=[];if(!Array.isArray(state.wyckoffEvents))state.wyckoffEvents=[];let deferredPrompt=null;function save(){localStorage.setItem(KEY,JSON.stringify(state))}function log(text){state.logs.unshift({date:new Date().toLocaleString('vi-VN'),text});state.logs=state.logs.slice(0,100);save();renderLogs()}
function localTradingDate(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function intradayCandle(sym){
 const item=state.intraday?.[sym],snaps=item?.snapshots||[];
 if(!snaps.length)return null;
 const date=item.date||localTradingDate();
 if(date!==localTradingDate()||(state.candles[sym]||[]).some(x=>x.date===date))return null;
 const first=snaps[0],last=snaps[snaps.length-1];
 const prices=snaps.map(x=>+x.price).filter(Number.isFinite);
 const highs=snaps.map(x=>+x.high).filter(Number.isFinite);
 const lows=snaps.map(x=>+x.low).filter(Number.isFinite);
 if(!prices.length)return null;
 return {date,open:(snaps.find(x=>Number.isFinite(+x.open)&&+x.open>0)?.open||prices[0]),high:Math.max(...prices,...highs),low:Math.min(...prices,...lows),close:+last.price,volume:+last.volume||0,source:'Snapshot trong phiên',is_intraday:true,snapshot_count:snaps.length};
}
function rawCandles(sym){const rows=(state.candles[sym]||[]).slice();const live=intradayCandle(sym);if(live)rows.push(live);return rows.sort((a,b)=>a.date.localeCompare(b.date))}
// Normalize historical OHLC to CafeF adjusted-close basis for technical analysis.
// Keep raw candles separately for live quotes, positions and price alerts.
function candles(sym){return rawCandles(sym).map(x=>{const close=+x.close,adj=+x.adjusted_close,factor=Number.isFinite(adj)&&adj>0&&Number.isFinite(close)&&close>0?adj/close:1;return {...x,raw_open:+x.open,raw_high:+x.high,raw_low:+x.low,raw_close:close,adjustment_factor:factor,open:+x.open*factor,high:+x.high*factor,low:+x.low*factor,close:Number.isFinite(adj)&&adj>0?adj:close,adjustment_missing:!(Number.isFinite(adj)&&adj>0)}})}
// Momentum and relative strength use matched daily dates only; intraday snapshots are excluded.
function relativeStrengthMetrics(sym){
 const valid=rows=>rows.filter(x=>!x.is_intraday&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Number.isFinite(+x.close)&&+x.close>0);
 const stock=valid(candles(sym)),indexRows=valid(candles('VNINDEX')),idxByDate=new Map(indexRows.map(x=>[x.date,x]));
 const pairs=stock.map(x=>({date:x.date,stock:+x.close,index:+(idxByDate.get(x.date)?.close)})).filter(x=>Number.isFinite(x.index)&&x.index>0).sort((a,b)=>a.date.localeCompare(b.date));
 const n=pairs.length,last=pairs[n-1];
 const calc=period=>{if(!last||n<=period)return null;const base=pairs[n-1-period];if(!base||base.stock<=0||base.index<=0)return null;const stockReturn=(last.stock/base.stock-1)*100,indexReturn=(last.index/base.index-1)*100;return {stockReturn,indexReturn,relative:stockReturn-indexReturn,rsLine:(last.stock/last.index)/(base.stock/base.index)*100,date:last.date,baseDate:base.date}};
 return {count:n,lastDate:last?.date||null,m20:calc(20),m60:calc(60),m120:calc(120)};
}
// Draw Momentum and RS as two synchronized sub-panels below the price chart.
function drawMomentumRS(canvas,sym){
 if(!canvas)return;
 const stock=candles(sym).filter(x=>!x.is_intraday&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&+x.close>0);
 const index=candles('VNINDEX').filter(x=>!x.is_intraday&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&+x.close>0);
 const byDate=new Map(index.map(x=>[x.date,+x.close]));
 let pairs=stock.map(x=>({date:x.date,stock:+x.close,index:byDate.get(x.date)})).filter(x=>x.index>0).sort((a,b)=>a.date.localeCompare(b.date));
 const periods={20:[],60:[],120:[]};
 pairs=pairs.map((x,i)=>{const out={...x};for(const p of [20,60,120]){const b=pairs[i-p];out['m'+p]=b?(x.stock/b.stock-1)*100:null;out['rs'+p]=b?((x.stock/b.stock)/(x.index/b.index))*100:null;}return out});
 const limits={'1M':21,'3M':63,'6M':126,'1Y':252,'ALL':pairs.length},take=limits[chartRange]||63;
 pairs=pairs.slice(-Math.max(1,take));
 if(chartInterval!=='D'){const grouped=new Map();for(const x of pairs){const d=new Date(x.date+'T00:00:00Z'),key=chartInterval==='M'?x.date.slice(0,7):(()=>{const day=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()+4-day);const y=d.getUTCFullYear(),start=new Date(Date.UTC(y,0,1));return y+'-'+String(Math.ceil((((d-start)/86400000)+1)/7)).padStart(2,'0')})();grouped.set(key,x)}pairs=[...grouped.values()]}
 const dpr=window.devicePixelRatio||1,w=canvas.clientWidth||340,h=300;canvas.style.height=h+'px';canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
 const css=getComputedStyle(document.documentElement),get=k=>css.getPropertyValue(k).trim(),colors=[get('--blue')||'#6ea8fe',get('--green')||'#29c58a',get('--yellow')||'#f5c65d'];
 const left=48,right=12,top=25,panelH=108,gap=28,plotW=w-left-right;
 c.font='11px system-ui';c.fillStyle=get('--muted')||'#95a6bd';c.strokeStyle=get('--line')||'#293951';
 const drawPanel=(title,keyPrefix,subTop)=>{const keys=[20,60,120].map(p=>keyPrefix+p),vals=pairs.flatMap(x=>keys.map(k=>x[k])).filter(Number.isFinite);c.fillStyle=get('--text')||'#edf3fb';c.font='bold 12px system-ui';c.fillText(title,10,subTop-7);if(!vals.length){c.fillStyle=get('--muted')||'#95a6bd';c.fillText('Chưa đủ dữ liệu trùng ngày để tính',left,subTop+30);return}
 let min=Math.min(...vals),max=Math.max(...vals);if(max-min<1){min-=1;max+=1}const pad=(max-min)*.12;min-=pad;max+=pad;
 for(let j=0;j<3;j++){const y=subTop+j*panelH/2;c.beginPath();c.moveTo(left,y);c.lineTo(w-right,y);c.stroke();c.fillStyle=get('--muted')||'#95a6bd';c.fillText((max-(max-min)*j/2).toFixed(1),4,y+4)}
 keys.forEach((key,series)=>{c.beginPath();let started=false;pairs.forEach((x,i)=>{const v=x[key];if(!Number.isFinite(v)){started=false;return}const px=left+(pairs.length<=1?0:i/(pairs.length-1))*plotW,py=subTop+panelH-(v-min)/(max-min)*panelH;if(!started){c.moveTo(px,py);started=true}else c.lineTo(px,py)});c.strokeStyle=colors[series];c.lineWidth=1.8;c.stroke()});
 c.fillStyle=get('--muted')||'#95a6bd';c.font='10px system-ui';if(pairs.length){c.fillText(pairs[0].date,left,subTop+panelH+14);const last=pairs[pairs.length-1].date;c.fillText(last,Math.max(left,w-right-c.measureText(last).width),subTop+panelH+14)}
 };
 drawPanel('Momentum · hiệu suất giá (%)','m',top);
 drawPanel('RS Line · cổ phiếu / VNINDEX (mốc 100)','rs',top+panelH+gap);
 const legendY=h-8;c.font='10px system-ui';let lx=10;[20,60,120].forEach((p,i)=>{c.fillStyle=colors[i];c.fillRect(lx,legendY-7,9,3);c.fillStyle=get('--muted')||'#95a6bd';c.fillText(p+' phiên',lx+13,legendY);lx+=68});
}
function sma(a,n){return a.map((_,i)=>i+1<n?null:a.slice(i-n+1,i+1).reduce((s,v)=>s+v,0)/n)}function rsi(values,n=14){let out=Array(values.length).fill(null);if(values.length<=n)return out;let gain=0,loss=0;for(let i=1;i<=n;i++){let d=values[i]-values[i-1];gain+=Math.max(0,d);loss+=Math.max(0,-d)}let ag=gain/n,al=loss/n;out[n]=al===0?(ag===0?50:100):ag===0?0:100-100/(1+ag/al);for(let i=n+1;i<values.length;i++){let d=values[i]-values[i-1];ag=(ag*(n-1)+Math.max(0,d))/n;al=(al*(n-1)+Math.max(0,-d))/n;out[i]=al===0?(ag===0?50:100):ag===0?0:100-100/(1+ag/al)}return out}
function metrics(sym){
 const raw=rawCandles(sym),a=candles(sym),cl=a.map(x=>+x.close),vol=a.map(x=>+x.volume);
 const ma10=sma(cl,10),ma20=sma(cl,20),ma50=sma(cl,50),ma200=sma(cl,200);
 const vma5=sma(vol,5),vma10=sma(vol,10),vma20=sma(vol,20),rs=rsi(cl);
 const i=a.length-1,last=a[i],rawLast=raw[i],rawPrev=raw[i-1];
 const priorVol=vol.slice(Math.max(0,i-20),i),avgVol=priorVol.length?priorVol.reduce((s,x)=>s+x,0)/priorVol.length:null;
 const priorSpread=a.slice(Math.max(0,i-20),i).map(x=>Math.max(0,x.high-x.low));
 const avgSpread=priorSpread.length?priorSpread.reduce((s,x)=>s+x,0)/priorSpread.length:null;
 const tail=cl.slice(-20),mean=tail.length?tail.reduce((s,x)=>s+x,0)/tail.length:null;
 const sd=tail.length?Math.sqrt(tail.reduce((s,x)=>(s+(x-mean)**2),0)/tail.length):null;
 const gaps=a.slice(1).map((x,j)=>(new Date(x.date+'T00:00:00')-new Date(a[j].date+'T00:00:00'))/86400000).filter(x=>x>0).sort((x,y)=>x-y);const medianGap=gaps.length?gaps[Math.floor(gaps.length/2)]:null;const sparseTrading=medianGap!==null&&medianGap>3;return {a,last,rawLast,rawPrev,medianGap,sparseTrading,ma10:ma10[i],ma20:ma20[i],ma50:ma50[i],ma200:ma200[i],vma5:vma5[i],vma10:vma10[i],vma20:vma20[i],rsi:rs[i],bbMid:mean,bbUp:mean==null?null:mean+2*sd,bbLow:mean==null?null:mean-2*sd,prev:a[i-1],avgVol,avgSpread,volumeRatio:avgVol>0&&last?last.volume/avgVol:null};
}
function analyze(sym){
 let m=metrics(sym),x=m.last,p=m.prev;
 if(!x)return {tone:'warn',label:'Chưa có dữ liệu',text:'Mã này chưa có OHLCV. Hãy chạy cập nhật dữ liệu GitHub Actions hoặc nhập CSV.',signals:[],m};
 const a=m.a,signals=[],n=a.length,spread=Math.max(0,x.high-x.low),body=Math.abs(x.close-x.open),closePos=spread?(x.close-x.low)/spread:.5;
 const volRatio=m.volumeRatio,prev20=a.slice(Math.max(0,n-21),Math.max(0,n-1));
 const priorLow=prev20.length?Math.min(...prev20.map(z=>z.low)):null,priorHigh=prev20.length?Math.max(...prev20.map(z=>z.high)):null;
 const avgSpread=prev20.length?prev20.reduce((s,z)=>s+Math.max(0,z.high-z.low),0)/prev20.length:0;
 let tone='warn',label='Chờ xác nhận';
 if(n<20){
   return {tone,label:'Dữ liệu chưa đủ',text:`Hiện có ${n} phiên; nên có ít nhất 20 phiên để so sánh vùng giá và khối lượng. Không kết luận Spring/Upthrust khi thiếu bối cảnh.`,signals:['Bổ sung dữ liệu lịch sử trước khi đánh giá cấu trúc Wyckoff.'],m};
 }
 const sensitivity=state.settings.sensitivity||'normal';
 const highVol=volRatio!==null&&volRatio>=(sensitivity==='strict'?1.5:1.25);
 const lowVol=volRatio!==null&&volRatio<=(sensitivity==='strict'?.65:.75);
 const wideSpread=avgSpread>0&&spread>=avgSpread*(sensitivity==='strict'?1.4:1.2);
 // Spring candidate: breaks recent support, closes back above it, preferably with muted volume.
 if(x.low<priorLow&&x.close>priorLow&&closePos>.55){
   signals.push(`ỨNG VIÊN SPRING: giá xuyên đáy vùng ${fmtPrice(priorLow)} rồi đóng trở lại phía trên. ${lowVol?'Khối lượng thấp tương đối, phù hợp giả thuyết hấp thụ cung.':'Khối lượng chưa thấp rõ rệt; cần phiên sau xác nhận.'} Xác nhận: giữ được vùng vừa lấy lại và có nhịp tăng tiếp diễn.`);
   tone='good';label='Ứng viên Spring';
 }
 // Upthrust candidate: breaks recent resistance and closes back below it.
 if(x.high>priorHigh&&x.close<priorHigh&&closePos<.6){
   signals.push(`ỨNG VIÊN UPTHRUST: giá vượt đỉnh vùng ${fmtPrice(priorHigh)} nhưng đóng lại bên dưới. ${highVol?'Khối lượng cao, cần cảnh giác lực cung/phá vỡ thất bại.':'Khối lượng chưa xác nhận rõ.'} Xác nhận tiêu cực: phiên sau không lấy lại được vùng breakout.`);
   tone='bad';label='Ứng viên Upthrust';
 }
 // SOS: wide bullish spread, closes near high, volume above average and/or breaks resistance.
 if(x.close>x.open&&closePos>=.75&&wideSpread&&highVol&&(x.close>priorHigh||!signals.length)){
   signals.push(`ỨNG VIÊN SOS: nến tăng biên độ rộng, đóng gần đỉnh, khối lượng ${fmt(volRatio,2)}× trung bình và ${x.close>priorHigh?'đóng vượt vùng đỉnh gần đây.':'chưa vượt rõ vùng đỉnh gần đây.'} Chờ retest/LPS với khối lượng co lại để xác nhận.`);
   if(!signals.some(s=>s.includes('UPTHRUST'))){tone='good';label='Ứng viên SOS'}
 }
 // SOW: wide bearish spread, closes near low, high volume and/or support breakdown.
 if(x.close<x.open&&closePos<=.25&&wideSpread&&highVol&&(x.close<priorLow||!signals.length)){
   signals.push(`ỨNG VIÊN SOW: nến giảm biên độ rộng, đóng gần đáy, khối lượng ${fmt(volRatio,2)}× trung bình và ${x.close<priorLow?'đóng thủng đáy vùng gần đây.':'chưa thủng rõ vùng hỗ trợ gần đây.'} Cảnh giác nhịp hồi yếu/LPSY.`);
   tone='bad';label='Ứng viên SOW';
 }
 if(lowVol&&spread>0&&body/spread<.35){
   signals.push(`NO SUPPLY/THIẾU CẦU TIỀM NĂNG: biên độ hẹp và khối lượng chỉ ${fmt(volRatio,2)}× trung bình. Cần xem vị trí: khối lượng thấp sau nhịp giảm có thể là thiếu cung; sau nhịp tăng có thể là thiếu cầu. Không tự động coi là tín hiệu mua.`);
 }
 if(highVol&&spread>0&&body/spread<.25){
   signals.push('Nến thân hẹp với khối lượng cao: có thể có hấp thụ hoặc xung đột cung/cầu; cần xem vị trí đóng cửa và phản ứng phiên sau, chưa đủ kết luận.');
 }
 if(p&&x.low<p.low&&x.close>p.close&&closePos>.6&&x.low>=priorLow){
   signals.push('Có dấu hiệu rũ bỏ trong ngày, nhưng chưa phá đáy vùng đủ rõ để gọi là Spring. Theo dõi khả năng kiểm định cung.');
 }
 if(m.ma10)signals.push(x.close>m.ma10?'Giá trên MA10: động lượng ngắn hạn đang giữ.':'Giá dưới MA10: động lượng ngắn hạn yếu hơn.');
 if(m.ma50)signals.push(x.close>m.ma50?'Giá trên MA50: xu hướng trung hạn thuận lợi hơn.':'Giá dưới MA50: cấu trúc trung hạn cần thận trọng.');
 if(m.rsi!=null)signals.push(`RSI(14) ${m.rsi.toFixed(1)}: ${m.rsi>70?'vùng quá mua, tránh đuổi giá':m.rsi<30?'vùng quá bán, vẫn cần xác nhận giá/khối lượng':'chưa ở vùng cực đoan'}.`);
 if(!signals.length)signals.push('Chưa có tín hiệu Wyckoff/VSA nổi bật theo quy tắc sàng lọc. Kiểm tra cấu trúc nền, hỗ trợ/kháng cự và hành vi các phiên kế tiếp.');
 const text=signals.join(' ');
 return {tone,label,text,signals,m};
}
function sessionAnalysis(m){
 const x=m?.last,a=m?.a||[];
 if(!x)return '<p>Chưa có phiên dữ liệu để phân tích.</p>';
 if(a.length<5)return '<p>Cần tối thiểu 5 phiên để so sánh hành vi giá/khối lượng; chưa đủ cơ sở kết luận VSA/Wyckoff.</p>';
 const prior=a.slice(Math.max(0,a.length-21),a.length-1),spread=Math.max(0,x.high-x.low),body=Math.abs(x.close-x.open),range=spread;
 const avgSpread=prior.length?prior.reduce((s,z)=>s+Math.max(0,z.high-z.low),0)/prior.length:0;
 const avgVol=prior.length?prior.reduce((s,z)=>s+(+z.volume||0),0)/prior.length:0;
 const vr=avgVol?x.volume/avgVol:null,sr=avgSpread?spread/avgSpread:null,cp=range?(x.close-x.low)/range:.5;
 const upper=range?x.high-Math.max(x.open,x.close):0,lower=range?Math.min(x.open,x.close)-x.low:0;
 const hi=prior.length?Math.max(...prior.map(z=>z.high)):null,lo=prior.length?Math.min(...prior.map(z=>z.low)):null;
 const candle=x.close>x.open?'nến tăng':x.close<x.open?'nến giảm':'doji/đóng bằng';
 const spreadText=sr==null?'chưa đủ mẫu':sr>=1.5?'rộng bất thường':sr>=1.15?'rộng hơn trung bình':sr<=.7?'hẹp':'gần trung bình';
 const volText=vr==null?'chưa đủ mẫu':vr>=1.5?'cao rõ':vr>=1.2?'cao hơn trung bình':vr<=.7?'thấp rõ':vr<=.85?'thấp hơn trung bình':'quanh trung bình';
 let read=[];
 read.push('Phiên '+x.date+': '+candle+', biên độ '+fmtPrice(spread)+' ('+spreadText+'), khối lượng '+fmt(x.volume)+' cp ('+(vr==null?'—':fmt(vr,2)+'×')+' TB '+prior.length+' phiên; '+volText+').');
 read.push('Vị trí đóng cửa: '+fmt(cp*100,0)+'% biên độ tính từ đáy; râu trên '+fmtPrice(upper)+', râu dưới '+fmtPrice(lower)+'. '+(cp>=.75?'Bên mua giữ giá tốt đến cuối phiên.':cp<=.25?'Bên bán ép giá về gần đáy phiên.':'Đóng cửa ở giữa biên độ, thế cân bằng chưa rõ.'));
 if(hi!=null&&x.high>hi&&x.close<hi)read.push('Vượt đỉnh '+fmtPrice(hi)+' nhưng đóng dưới đỉnh cũ: dấu hiệu thất bại breakout/ứng viên Upthrust; cần phiên sau xác nhận, chưa thể kết luận phân phối chỉ từ một nến.');
 else if(lo!=null&&x.low<lo&&x.close>lo)read.push('Xuyên đáy '+fmtPrice(lo)+' rồi đóng trở lại trên đáy cũ: ứng viên Spring nếu xảy ra sau vùng tích lũy; cần kiểm định cung và phiên tăng xác nhận.');
 else if(hi!=null&&x.close>hi)read.push('Đóng cửa vượt đỉnh tham chiếu '+fmtPrice(hi)+': có yếu tố sức mạnh/SOS nếu biên độ và khối lượng ủng hộ; theo dõi retest/LPS.');
 else if(lo!=null&&x.close<lo)read.push('Đóng cửa dưới đáy tham chiếu '+fmtPrice(lo)+': có yếu tố yếu/SOW; chú ý nhịp hồi yếu và nguy cơ tiếp diễn giảm.');
 else read.push('Giá vẫn nằm trong biên độ đỉnh/đáy của nhóm '+prior.length+' phiên trước; cần xem phản ứng tại biên, không gán nhãn Spring/Upthrust khi chưa có phá vỡ rõ.');
 if(m.ma10!=null)read.push('MA10 '+fmtPrice(m.ma10)+': '+(x.close>m.ma10?'giá đang ở trên MA10':'giá đang ở dưới MA10')+'.');
 if(m.ma50!=null)read.push('MA50 '+fmtPrice(m.ma50)+': '+(x.close>m.ma50?'giá đang ở trên MA50':'giá đang ở dưới MA50')+'.');
 let scenario;
 if(x.close>x.open&&cp>=.7&&vr!=null&&vr>=1.2)scenario='Kịch bản thuận: có thể là sức cầu/SOS nếu vị trí nằm gần vùng cản hoặc thoát nền. Không mua đuổi chỉ vì khối lượng cao; chờ retest với khối lượng co lại.';
 else if(x.close<x.open&&cp<=.3&&vr!=null&&vr>=1.2)scenario='Kịch bản thận trọng: áp lực cung nổi bật, có thể là SOW nếu thủng hỗ trợ. Tránh bắt đáy vội; quan sát phiên hồi và mức khối lượng.';
 else if(vr!=null&&vr<=.75&&spread>0&&body/range<.4)scenario='Kịch bản chờ: nến/khối lượng co lại có thể là No Supply hoặc No Demand tùy vị trí trong xu hướng. Cần phiên xác nhận; tín hiệu này đứng riêng không phải lệnh mua/bán.';
 else scenario='Kịch bản trung tính: tín hiệu phiên chưa đủ mạnh để xác nhận SOS/SOW/Spring/Upthrust. Đánh giá tiếp diễn 1–3 phiên tới và phản ứng tại hỗ trợ/kháng cự.';
 return '<p><b>Đọc phiên gần nhất ('+x.date+')</b></p><ul>'+read.map(t=>'<li>'+t+'</li>').join('')+'</ul><p><b>Kịch bản cần theo dõi:</b> '+scenario+'</p><p class="muted tiny">Định lượng dựa trên dữ liệu trong snapshot, so với tối đa 20 phiên trước đó. Đây là bộ lọc quy tắc, không phải nhận diện chắc chắn dòng tiền lớn; nếu dữ liệu phiên mới chưa có, kết quả chỉ phản ánh phiên cuối đang tải.</p>';
}
function advancedAnalysis(m){
 const a=m?.a||[],x=m?.last;if(!x)return '<p>Chưa có dữ liệu OHLCV.</p>';
 if(a.length<40)return '<p>Cần ít nhất khoảng 40 phiên để phân tích cấu trúc trung hạn; dữ liệu hiện có '+a.length+' phiên. Chưa đủ cơ sở nhận diện pha Wyckoff.</p>';
 const closes=a.map(z=>+z.close),vols=a.map(z=>+z.volume),highs=a.map(z=>+z.high),lows=a.map(z=>+z.low);
 const ma20=sma(closes,20),ma50=sma(closes,50),ma200=sma(closes,200),i=a.length-1;
 const pct=(v)=>v==null?'—':(v>=0?'+':'')+fmt(v,1)+'%';
 const change=(n)=>a.length>n?(x.close/a[a.length-1-n].close-1)*100:null;
 const yearWindow=a.slice(-252),hi=Math.max(...yearWindow.map(z=>+z.high)),lo=Math.min(...yearWindow.map(z=>+z.low)),range=hi-lo,position=range?(x.close-lo)/range*100:50;
 const trend=(m.ma50!=null&&m.ma200!=null)?(m.ma50>m.ma200&&x.close>m.ma50?'Tăng trung hạn':m.ma50<m.ma200&&x.close<m.ma50?'Giảm trung hạn':'Chuyển tiếp / đi ngang'):(m.ma50!=null?(x.close>m.ma50?'Trên MA50':'Dưới MA50'):'Chưa đủ dữ liệu MA');
 const maText=[['MA20',m.ma20],['MA50',m.ma50],['MA200',m.ma200]].map(([k,v])=>k+' '+fmtPrice(v)).join(' · ');
 const recent=a.slice(-60),events=[];
 for(let j=Math.max(20,a.length-60);j<a.length;j++){
  const z=a[j],prior=a.slice(j-20,j);if(prior.length<15)continue;
  const prHi=Math.max(...prior.map(q=>+q.high)),prLo=Math.min(...prior.map(q=>+q.low));
  const avgV=prior.reduce((s,q)=>s+(+q.volume||0),0)/prior.length,avgR=prior.reduce((s,q)=>s+(+q.high-(+q.low)),0)/prior.length;
  const sp=Math.max(0,+z.high-(+z.low)),cp=sp?(+z.close-(+z.low))/sp:.5,vr=avgV?(+z.volume)/avgV:0,sr=avgR?sp/avgR:0;
  const add=(name,desc,level)=>{
  const strength=vr>=1.5&&sr>=1.2?'Mạnh về spread/volume':vr>=1.25||sr>=1.2?'Trung bình':'Yếu/chưa nổi bật';
  const next=a.slice(j+1,Math.min(a.length,j+4));
  let follow='Chưa có phiên sau để đánh giá';
  if(next.length){const closes=next.map(q=>+q.close);if(name.includes('Spring')||name.includes('SOS'))follow=Math.max(...closes)>+z.close?'Có nhịp tăng tiếp diễn':'Chưa thấy tăng tiếp diễn';else if(name.includes('Upthrust')||name.includes('SOW'))follow=Math.min(...closes)<+z.close?'Có áp lực giảm tiếp diễn':'Chưa thấy giảm tiếp diễn';else follow='Cần đọc cùng vị trí trong xu hướng';}
  events.push({date:z.date,name,desc,level,strength,follow,volRatio:vr,spreadRatio:sr,closePosition:cp});
 };
  if(+z.low<prLo&&+z.close>prLo&&cp>.55)add('Spring ứng viên','Xuyên đáy 20 phiên rồi đóng trở lại phía trên; cần phiên Test/đà tăng xác nhận.','warn');
  if(+z.high>prHi&&+z.close<prHi&&cp<.55)add('Upthrust ứng viên','Vượt đỉnh 20 phiên nhưng đóng dưới vùng breakout; theo dõi thất bại tiếp diễn.','bad');
  if(+z.close>+z.open&&cp>=.75&&sr>=1.2&&vr>=1.25)add('SOS ứng viên','Spread rộng, đóng gần cao, khối lượng cao hơn nền; chờ LPS/retest.','good');
  if(+z.close<+z.open&&cp<=.25&&sr>=1.2&&vr>=1.25)add('SOW ứng viên','Spread rộng, đóng gần thấp, khối lượng cao; kiểm tra hỗ trợ và nhịp hồi.','bad');
  if(vr>=1.5&&sr<=.75&&cp>.55)add('Stopping Volume / hấp thụ tiềm năng','Khối lượng đột biến nhưng biên độ hẹp và đóng nửa trên; cần xem sau nhịp giảm và phản ứng kế tiếp.','warn');
  if(vr<=.65&&sr<=.8&&+z.close<+z.open)add('No Supply tiềm năng','Nến giảm hẹp, khối lượng thấp; có ý nghĩa hơn nếu xuất hiện sau nhịp giảm và được phiên sau xác nhận.','good');
  if(vr<=.65&&sr<=.8&&+z.close>+z.open)add('No Demand tiềm năng','Nến tăng hẹp, khối lượng thấp; cảnh báo nếu xuất hiện trong nhịp hồi dưới kháng cự.','warn');
 }
 const lastEvents=events.slice(-60).reverse();
 let phase='Chưa đủ bằng chứng để phân loại pha Wyckoff';
 if(m.ma50!=null&&x.close>m.ma50&&position<45)phase='Có thể đang tái tích lũy / kiểm định vùng dưới trong xu hướng tăng';
 else if(m.ma50!=null&&x.close<m.ma50&&position>60)phase='Có thể là hồi kỹ thuật trong cấu trúc yếu; cần theo dõi LPSY/SOW';
 else if(position<30&&m.rsi!=null&&m.rsi<45)phase='Nằm gần vùng thấp của biên 1 năm; cần tìm SC–AR–ST/Spring, chưa mặc định là tích lũy';
 else if(position>75&&m.rsi!=null&&m.rsi>60)phase='Nằm gần vùng cao của biên 1 năm; cần cảnh giác BC/UTAD và kiểm tra cung';
 const rows=lastEvents.length?lastEvents.map(e=>'<tr><td>'+e.date+'</td><td><b>'+e.name+'</b> · '+e.strength+'<br><span class="muted tiny">'+e.desc+' KL/TB20 '+fmt(e.volRatio,2)+'× · Spread/TB20 '+fmt(e.spreadRatio,2)+'× · Đóng cửa '+fmt(e.closePosition*100,0)+'% biên độ. '+e.follow+'.</span></td></tr>').join(''):'<tr><td colspan="2">Chưa phát hiện sự kiện nổi bật theo bộ lọc hiện tại.</td></tr>';
 return '<div class="notice"><b>Bối cảnh 1 năm</b><p>'+trend+' · Biên giá '+fmtPrice(lo)+'–'+fmtPrice(hi)+' · Vị trí hiện tại '+fmt(position,0)+'% biên độ.</p><p>Hiệu suất 1 tháng: '+pct(change(21))+' · 3 tháng: '+pct(change(63))+' · 6 tháng: '+pct(change(126))+' · 12 tháng: '+pct(change(252))+' · MA: '+maText+'</p><p><b>Giả thuyết pha:</b> '+phase+'</p><p class="muted tiny">Phân loại pha là giả thuyết dựa trên vị trí giá và MA, không thay thế việc xác nhận cấu trúc SC/AR/ST hoặc BC/AR/ST.</p></div><h3 style="font-size:14px;margin:14px 0 6px">Lịch sử tín hiệu Wyckoff + VSA (60 phiên gần nhất)</h3><div class="tablewrap"><table><thead><tr><th>Ngày</th><th>Sự kiện và diễn giải</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="muted tiny">Các tín hiệu là bộ lọc định lượng: so sánh spread và volume với 20 phiên trước đó, không phải nhận diện chắc chắn hành vi tổ chức. No Supply/No Demand, Spring/Upthrust và SOS/SOW cần xác nhận bằng diễn biến sau tín hiệu.</p>';
}
function fmtPrice(n){return n==null?'—':fmt(n,2)}function activeSymbol(){return $('analysisSymbol')?.value||state.stocks[0]?.symbol}function fillSelect(id,val){let el=$(id);if(!el)return;let old=val||el.value;el.innerHTML=state.stocks.map(s=>`<option value="${s.symbol}">${s.symbol}</option>`).join('');if(state.stocks.some(s=>s.symbol===old))el.value=old}
const PORTFOLIO_WORKER='https://vietstock-portfolio-syncolio-sync.pttamdng.workers.dev/';
function privateStatus(message,good=false){const el=$('privateSyncStatus');if(el){el.className='notice '+(good?'good':'warn');el.textContent=message}}
function renderSyncHistory(){const el=$('privateSyncHistory');if(!el)return;const items=(state.logs||[]).filter(x=>/đồng bộ|GitHub xác nhận|GitHub chưa xác nhận|Cloudflare/.test(x.text)).slice(0,6);el.innerHTML=items.length?items.map(x=>'<div class="tiny muted" style="padding:6px 0;border-bottom:1px solid var(--line)"><b>'+x.date+'</b><br>'+x.text.replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</div>').join(''):'<small class="muted">Chưa có lịch sử đồng bộ.</small>'}
async function privateRequest(method,body){const options=method==='GET'?{method:'GET',cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({positions:body})};const response=await fetch(PORTFOLIO_WORKER,options);const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error('Cloudflare Worker (HTTP '+response.status+'): '+(data.detail||data.error||'Không đọc được phản hồi'));if(method==='GET'){if(data.status!=='ok'||!data.portfolio)throw new Error(data.message||'Worker chưa trả về danh mục');return data.portfolio}if(data.status!=='queued'||!data.request_id)throw new Error(data.message||data.error||'Worker chưa xác nhận yêu cầu');return data}
let privateSyncQueue=Promise.resolve();
const waitForSync=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function syncPrivatePortfolio(){const snapshot=JSON.parse(JSON.stringify(state.positions));const run=async()=>{try{privateStatus('Đang gửi danh mục lên GitHub…');const queued=await privateRequest('POST',snapshot);privateStatus('GitHub đã nhận yêu cầu. Đang chờ ghi portfolio.json…');let lastError='';for(let attempt=0;attempt<60;attempt++){await waitForSync(2000);try{const remote=await privateRequest('GET');const same=JSON.stringify(remote.positions||{})===JSON.stringify(snapshot);if(remote.last_request_id===queued.request_id||same){const count=Object.keys(snapshot).length;const message='GitHub đã xác nhận lưu '+count+' vị thế ('+Object.keys(snapshot).join(', ')+').';privateStatus(message,true);log(message);renderSyncHistory();return true}}catch(e){lastError=e.message}}throw new Error('Chưa nhận được xác nhận từ portfolio.json sau 120 giây. Yêu cầu vẫn có thể đang được GitHub Actions xử lý; đây không phải kết luận thao tác thất bại. Hãy kiểm tra lại sau, không cần gửi lại ngay.'+(lastError?' Chi tiết đọc lại: '+lastError:''))}catch(e){const message='Đồng bộ chưa được xác nhận: '+e.message+' Dữ liệu trên điện thoại vẫn được giữ.';privateStatus(message,false);log(message);renderSyncHistory();return false}};const task=privateSyncQueue.catch(()=>{}).then(()=>{if(navigator.locks?.request)return navigator.locks.request('vsl-private-portfolio-write',run);return run()});privateSyncQueue=task.then(()=>undefined,()=>undefined);return task}
async function connectPrivatePortfolio(){try{privateStatus('Đang kết nối kho danh mục qua Cloudflare…');const remote=await privateRequest('GET');state.positions={...(remote.positions||{}),...state.positions};save();render();const ok=await syncPrivatePortfolio();if(ok){toast('Đã kết nối và xác nhận đồng bộ kho riêng tư.')}else toast('Đã đọc được kho riêng tư nhưng chưa xác nhận ghi thành công.')}catch(e){privateStatus('Kết nối thất bại: '+e.message+' Danh mục trên điện thoại vẫn được giữ.',false);toast('Chưa kết nối được kho riêng tư. Xem chi tiết trong Cài đặt.')}}
function disconnectPrivatePortfolio(){privateStatus('Đã ngắt thao tác đồng bộ trên thiết bị. Dữ liệu GitHub và dữ liệu trên điện thoại không bị xóa.',true)}

function pruneValidationSnapshots(){
 const cutoff=new Date();cutoff.setDate(cutoff.getDate()-90);const min=cutoff.toISOString().slice(0,10);
 state.validationSnapshots=(state.validationSnapshots||[]).filter(x=>x.date>=min);
}
function validationSnapshotFor(sym,date){
 const m=metrics(sym),x=m?.last;if(!x)return null;
 const an=analyze(sym),d=decisionAssessment(m,sym),rs=relativeStrengthMetrics(sym),wy=an;
 let risk=null;try{risk=typeof riskLevels==='function'?riskLevels(m,sym,state.positions?.[sym]||{}):null}catch{}
 return {date,capturedAt:new Date().toISOString(),symbol:sym,dataDate:x.date,price:+x.close,open:+x.open,high:+x.high,low:+x.low,volume:+x.volume,
  kpi:{ma10:m.ma10??null,ma20:m.ma20??null,ma50:m.ma50??null,ma200:m.ma200??null,rsi:m.rsi??null,volumeRatio:m.volumeRatio??null,
   momentum20:rs.m20?.stockReturn??null,momentum60:rs.m60?.stockReturn??null,momentum120:rs.m120?.stockReturn??null,
   relative20:rs.m20?.relative??null,relative60:rs.m60?.relative??null,relative120:rs.m120?.relative??null,
   rsLine20:rs.m20?.rsLine??null,rsLine60:rs.m60?.rsLine??null,rsLine120:rs.m120?.rsLine??null},
  analysis:{label:an.label||'',signals:(an.signals||[]).slice(0,8),text:an.text||''},
  recommendation:{action:d.action||'',tone:d.tone||'',reason:d.reason||'',plan:d.plan||'',context:d.context||'',structure:d.structure||'',scores:d.scores||'',confidence:d.confidence||''},
  risk:risk?.ready?{stop:risk.stop,target1:risk.target1,target2:risk.target2,trailingStop:risk.trailingStop}:null};
}
function captureValidationSnapshot(){
 pruneValidationSnapshots();
 // A snapshot belongs to the latest actual trading-data date, not the phone's calendar date.
 // This prevents stale Friday candles being captured again on Saturday/Sunday or a later non-trading day.
 const symbols=[...new Set(['VNINDEX',...(state.validationSymbols||[])])],records=[],existingKeys=new Set();
 const keyOf=x=>String(x.symbol||'')+'|'+String(x.dataDate||x.date||'');
 // Clean duplicates created by earlier versions; preserve the earliest saved snapshot for each symbol/data date.
 state.validationSnapshots=(state.validationSnapshots||[]).filter(x=>{
  const key=keyOf(x);if(existingKeys.has(key))return false;existingKeys.add(key);return true;
 });
 for(const sym of symbols){
  const m=metrics(sym),last=m?.last;if(!last?.date)continue;
  const dataDate=String(last.date),key=sym+'|'+dataDate;
  if(existingKeys.has(key))continue;
  const row=validationSnapshotFor(sym,dataDate);
  if(row){records.push(row);existingKeys.add(key)}
 }
 if(!records.length){save();return {saved:0,exists:existingKeys.size>0,skipped:existingKeys.size,missing:symbols.filter(sym=>!existingKeys.has(sym+'|'+String(metrics(sym)?.last?.date||'')))}}
 state.validationSnapshots.push(...records);pruneValidationSnapshots();save();
 return {saved:records.length,exists:false,skipped:existingKeys.size-records.length,missing:symbols.filter(sym=>!existingKeys.has(sym+'|'+String(metrics(sym)?.last?.date||'')))};
}
function maybeAutoCaptureValidation(){
 const d=new Date(),day=d.getDay(),mins=d.getHours()*60+d.getMinutes();
 if(day===0||day===6||mins<8*60+40||mins>9*60+15)return;
 captureValidationSnapshot();
}
function validationOutcomes(snap,horizon){
 const rows=candles(snap.symbol).filter(x=>!x.is_intraday&&x.date>snap.dataDate&&Number.isFinite(+x.close)&&+x.close>0).sort((a,b)=>a.date.localeCompare(b.date));
 if(rows.length<horizon)return null;
 const window=rows.slice(0,horizon),future=window[horizon-1],high=Math.max(...window.map(x=>+x.high)),low=Math.min(...window.map(x=>+x.low)),ret=(+future.close/snap.price-1)*100,r=snap.risk||{};
 const stop=Number(r.stop),tp1=Number(r.target1),tp2=Number(r.target2),trail=Number(r.trailingStop);
 const stopHit=Number.isFinite(stop)&&stop>0&&window.some(x=>+x.low<=stop);
 const tp1Hit=Number.isFinite(tp1)&&tp1>0&&window.some(x=>+x.high>=tp1);
 const tp2Hit=Number.isFinite(tp2)&&tp2>0&&window.some(x=>+x.high>=tp2);
 const trailingHit=Number.isFinite(trail)&&trail>0&&window.some(x=>+x.low<=trail);
 let firstTouch='NONE';
 for(const candle of window){
  const sl=Number.isFinite(stop)&&stop>0&&+candle.low<=stop;
  const tp=Number.isFinite(tp1)&&tp1>0&&+candle.high>=tp1;
  if(sl&&tp){firstTouch='AMBIGUOUS';break}
  if(sl){firstTouch='STOP';break}
  if(tp){firstTouch='TP1';break}
 }
 const indexRows=candles('VNINDEX'),baseIndex=indexRows.find(x=>!x.is_intraday&&x.date===snap.dataDate&&Number.isFinite(+x.close)&&+x.close>0);
 const futureIndex=window.map(x=>indexRows.find(v=>!v.is_intraday&&v.date===x.date)).filter(Boolean);
 const benchmarkReturn=baseIndex&&futureIndex.length===horizon?(+futureIndex[horizon-1].close/+baseIndex.close-1)*100:null;
 return {date:future.date,price:+future.close,ret,benchmarkReturn,excessReturn:benchmarkReturn==null?null:ret-benchmarkReturn,high,low,
  mfe:(high/snap.price-1)*100,mae:(low/snap.price-1)*100,stopHit,tp1Hit,tp2Hit,trailingHit,firstTouch};
}
function recommendationClass(action){
 const a=String(action||'').toUpperCase();
 if(/MUA|CANH MUA/.test(a))return 'BUY';
 if(/BÁN|BAN|GIẢM|GIAM|THOÁT|CUT/.test(a))return 'SELL';
 if(/HỒI PHỤC|HOI PHUC/.test(a))return 'WATCH_RECOVERY';
 if(/TẠO ĐÁY|TAO DAY/.test(a))return 'WATCH_BOTTOM';
 if(/CHỜ XÁC NHẬN|CHO XAC NHAN/.test(a))return 'WAIT_CONFIRM';
 if(/RETEST/.test(a))return 'WATCH_RETEST';
 if(/GIỮ|GIU|HOLD/.test(a))return 'HOLD';
 if(/THEO DÕI|THEO DOI/.test(a))return 'WATCH';
 return 'OTHER';
}
function validationClassLabel(key){
 return ({BUY:'MUA / CANH MUA',SELL:'BÁN / GIẢM',HOLD:'GIỮ',WAIT_CONFIRM:'CHỜ XÁC NHẬN',WATCH_RECOVERY:'THEO DÕI HỒI PHỤC',WATCH_BOTTOM:'THEO DÕI TẠO ĐÁY',WATCH_RETEST:'THEO DÕI RETEST',WATCH:'THEO DÕI KHÁC',OTHER:'CHƯA PHÂN LOẠI'})[key]||key;
}
function renderValidation(){
 const list=$('validationRows'),report=$('validationReport'),status=$('validationStatus');if(!list||!report)return;
 pruneValidationSnapshots();const syms=state.validationSymbols||[],all=state.validationSnapshots||[];
 list.innerHTML=syms.map(sym=>{const ss=all.filter(x=>x.symbol===sym),latest=[...ss].sort((a,b)=>String(b.dataDate||b.date).localeCompare(String(a.dataDate||a.date)))[0];return '<div class="stock"><div><b>'+sym+'</b><small>'+ss.length+' bản ghi · '+(latest?'Gần nhất '+(latest.dataDate||latest.date)+' · '+fmtPrice(latest.price):'Chưa có bản ghi')+'</small></div><button class="danger" data-validation-remove="'+sym+'">Xóa</button></div>'}).join('')||'<p class="muted tiny">Chưa có mã kiểm chứng. Thêm mã ở phía trên; mã kiểm chứng được tách riêng khỏi danh mục đầu tư.</p>';
 list.querySelectorAll('[data-validation-remove]').forEach(b=>b.onclick=()=>{const sym=b.dataset.validationRemove;state.validationSymbols=state.validationSymbols.filter(x=>x!==sym);save();renderValidation();toast('Đã bỏ '+sym+' khỏi danh sách kiểm chứng.')});
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const snaps=all.filter(x=>x.symbol!=='VNINDEX'),horizons=[1,3,5,10,20],classes=['BUY','SELL','HOLD','WAIT_CONFIRM','WATCH_RECOVERY','WATCH_BOTTOM','WATCH_RETEST','WATCH','OTHER'];
 const byHorizon=horizons.map(h=>{
  const vals=snaps.map(s=>({s,o:validationOutcomes(s,h)})).filter(z=>z.o),avg=vals.length?vals.reduce((a,z)=>a+z.o.ret,0)/vals.length:null;
  const win=vals.length?vals.filter(z=>z.o.ret>0).length/vals.length*100:null;
  const excess=vals.filter(z=>z.o.excessReturn!=null),exAvg=excess.length?excess.reduce((a,z)=>a+z.o.excessReturn,0)/excess.length:null;
  const risk=vals.filter(z=>z.s.risk?.stop),tp=vals.filter(z=>z.s.risk?.target1),trail=vals.filter(z=>z.s.risk?.trailingStop);
  return {h,vals,avg,win,exAvg,benchmarkN:excess.length,stopN:risk.length,stopPct:risk.length?risk.filter(z=>z.o.stopHit).length/risk.length*100:null,tpN:tp.length,tpPct:tp.length?tp.filter(z=>z.o.tp1Hit).length/tp.length*100:null,trailN:trail.length,trailPct:trail.length?trail.filter(z=>z.o.trailingHit).length/trail.length*100:null,ambiguous:vals.filter(z=>z.o.firstTouch==='AMBIGUOUS').length};
 });
 const horizonRows=byHorizon.map(z=>'<tr><td>'+z.h+' phiên</td><td>'+z.vals.length+'</td><td>'+(z.avg==null?'—':pct(z.avg))+'</td><td>'+(z.win==null?'—':pct(z.win))+'</td><td>'+(z.exAvg==null?'—':pct(z.exAvg))+' <small>('+z.benchmarkN+')</small></td><td>'+(z.stopPct==null?'—':pct(z.stopPct))+' <small>('+z.stopN+')</small></td><td>'+(z.tpPct==null?'—':pct(z.tpPct))+' <small>('+z.tpN+')</small></td><td>'+(z.trailPct==null?'—':pct(z.trailPct))+' <small>('+z.trailN+')</small></td><td>'+z.ambiguous+'</td></tr>').join('');
 const five=byHorizon.find(x=>x.h===5).vals;
 const categoryRows=classes.map(k=>{
  const a=five.filter(z=>recommendationClass(z.s.recommendation?.action)===k);if(!a.length)return '';
  const avg=a.reduce((n,z)=>n+z.o.ret,0)/a.length,win=a.filter(z=>z.o.ret>0).length/a.length*100,ex=a.filter(z=>z.o.excessReturn!=null),exAvg=ex.length?ex.reduce((n,z)=>n+z.o.excessReturn,0)/ex.length:null;
  const directional=k==='BUY'||k==='SELL',correct=directional?a.filter(z=>k==='BUY'?z.o.ret>0:z.o.ret<0).length/a.length*100:null;
  return '<tr><td>'+validationClassLabel(k)+'</td><td>'+a.length+'</td><td>'+pct(avg)+'</td><td>'+pct(win)+'</td><td>'+(exAvg==null?'—':pct(exAvg))+'</td><td>'+(correct==null?'Không áp dụng':pct(correct))+'</td></tr>';
 }).join('');
 const perSymbol=syms.map(sym=>{
  const ss=snaps.filter(x=>x.symbol===sym),a=ss.map(s=>({s,o:validationOutcomes(s,5)})).filter(z=>z.o);
  if(!a.length)return '<tr><td>'+esc(sym)+'</td><td>'+ss.length+'</td><td>0</td><td>—</td><td>—</td><td>—</td></tr>';
  const avg=a.reduce((n,z)=>n+z.o.ret,0)/a.length,win=a.filter(z=>z.o.ret>0).length/a.length*100,ex=a.filter(z=>z.o.excessReturn!=null),exAvg=ex.length?ex.reduce((n,z)=>n+z.o.excessReturn,0)/ex.length:null;
  const m20=a.map(z=>Number(z.s.kpi?.momentum20)).filter(Number.isFinite),r20=a.map(z=>Number(z.s.kpi?.relative20)).filter(Number.isFinite);
  return '<tr><td>'+esc(sym)+'</td><td>'+ss.length+'</td><td>'+a.length+'</td><td>'+pct(avg)+'</td><td>'+pct(win)+'</td><td>'+(exAvg==null?'—':pct(exAvg))+'</td></tr>';
 }).join('');
 const factorGroups=[{name:'Momentum 20 & RS 20 đồng thuận dương',test:s=>s.kpi?.momentum20!=null&&s.kpi?.relative20!=null&&Number.isFinite(Number(s.kpi.momentum20))&&Number.isFinite(Number(s.kpi.relative20))&&Number(s.kpi.momentum20)>0&&Number(s.kpi.relative20)>0},{name:'Momentum 20 & RS 20 đồng thuận âm',test:s=>s.kpi?.momentum20!=null&&s.kpi?.relative20!=null&&Number.isFinite(Number(s.kpi.momentum20))&&Number.isFinite(Number(s.kpi.relative20))&&Number(s.kpi.momentum20)<=0&&Number(s.kpi.relative20)<=0},{name:'Momentum 20 & RS 20 không đồng thuận',test:s=>s.kpi?.momentum20!=null&&s.kpi?.relative20!=null&&Number.isFinite(Number(s.kpi.momentum20))&&Number.isFinite(Number(s.kpi.relative20))&&((Number(s.kpi.momentum20)>0)!==(Number(s.kpi.relative20)>0))},{name:'Thiếu dữ liệu Momentum hoặc RS',test:s=>s.kpi?.momentum20==null||s.kpi?.relative20==null||!Number.isFinite(Number(s.kpi.momentum20))||!Number.isFinite(Number(s.kpi.relative20))}];
 const signalMap=new Map();
 five.forEach(z=>(z.s.analysis?.signals||[]).forEach(sig=>{const name=String(sig||'').trim();if(!name||!/\bSPRING\b|\bSOS\b|\bSOW\b|\bUTAD?\b|\bUPTHRUST\b|\bLPSY?\b|\bTEST\b|ABSORPTION|NO DEMAND|NO SUPPLY|CLIMAX|SHAKE.?OUT|RŨ BỎ|RUI BO/i.test(name))return;if(!signalMap.has(name))signalMap.set(name,[]);signalMap.get(name).push(z)}));
 const signalRows=[...signalMap.entries()].sort((a,b)=>b[1].length-a[1].length).slice(0,12).map(([name,a])=>{const avg=a.reduce((n,z)=>n+z.o.ret,0)/a.length,win=a.filter(z=>z.o.ret>0).length/a.length*100,ex=a.filter(z=>z.o.excessReturn!=null),exAvg=ex.length?ex.reduce((n,z)=>n+z.o.excessReturn,0)/ex.length:null;return '<tr><td>'+esc(name)+'</td><td>'+a.length+'</td><td>'+pct(avg)+'</td><td>'+pct(win)+'</td><td>'+(exAvg==null?'—':pct(exAvg))+'</td></tr>'}).join('')||'<tr><td colspan="5">Chưa có tín hiệu Wyckoff/VSA đủ dữ liệu để thống kê.</td></tr>';
 const factorRows=factorGroups.map(g=>{const a=five.filter(z=>g.test(z.s));if(!a.length)return '<tr><td>'+g.name+'</td><td>0</td><td>—</td><td>—</td><td>—</td></tr>';const avg=a.reduce((n,z)=>n+z.o.ret,0)/a.length,win=a.filter(z=>z.o.ret>0).length/a.length*100,ex=a.filter(z=>z.o.excessReturn!=null),exAvg=ex.length?ex.reduce((n,z)=>n+z.o.excessReturn,0)/ex.length:null;return '<tr><td>'+g.name+'</td><td>'+a.length+'</td><td>'+pct(avg)+'</td><td>'+pct(win)+'</td><td>'+(exAvg==null?'—':pct(exAvg))+'</td></tr>'}).join('');
 const total=snaps.length,dates=[...new Set(snaps.map(x=>x.dataDate||x.date))].sort(),complete5=five.length,latest=[...all].filter(x=>x.symbol==='VNINDEX').sort((a,b)=>String(b.dataDate||b.date).localeCompare(String(a.dataDate||a.date)))[0];
 const benchmarkCoverage=byHorizon.find(x=>x.h===5).benchmarkN;
 const quick=byHorizon.find(x=>x.h===5),qN=quick.vals.length,qAvg=quick.avg,qWin=quick.win,qEx=quick.exAvg;
 const enough=qN>=20, strong=qN>=50;
 let verdict='Chưa đủ dữ liệu',verdictTone='warn',verdictText='Cần thêm các phiên ghi nhận và chờ đủ 5 phiên sau mỗi lần ghi. Chưa nên dùng kết quả hiện tại để kết luận App tốt hay kém.';
 if(enough&&qAvg>0&&qWin>50&&qEx!=null&&qEx>0){verdict=strong?'Có dấu hiệu hiệu quả':'Có tín hiệu tích cực ban đầu';verdictTone='good';verdictText='Các nhận định có kết quả 5 phiên đang cho lợi suất trung bình dương, số lần tăng trên 50% và tốt hơn VN-Index. Đây mới là dấu hiệu ban đầu; cần mẫu lớn hơn và ít chồng lấn hơn để xác nhận.'}
 else if(enough&&qAvg<0&&qWin<50&&(qEx==null||qEx<0)){verdict='Hiệu quả đang yếu';verdictTone='bad';verdictText='Kết quả 5 phiên hiện nghiêng về bất lợi: lợi suất trung bình âm và số lần tăng dưới 50%. Nên rà soát quy tắc tín hiệu, nhưng chưa vội kết luận khi mẫu còn chồng lấn.'}
 else if(enough){verdict='Kết quả còn lẫn lộn';verdictTone='warn';verdictText='Một số chỉ số tích cực nhưng chưa đồng thuận. Cần xem App có thực sự vượt VN-Index và kết quả có ổn định qua nhiều giai đoạn hay không.'}
 const quickRead='<div class="notice '+verdictTone+'" style="margin:12px 0"><b>ĐÁNH GIÁ NHANH: '+verdict+'</b><p style="margin:6px 0 0">'+verdictText+'</p><small>Đánh giá theo kết quả sau 5 phiên · '+qN+' mẫu đủ hạn'+(strong?' · quy mô mẫu tương đối hơn':' · mẫu còn nhỏ')+'.</small></div>'+
 '<div class="indicator" style="margin:10px 0">'+
 '<div><span class="muted tiny">Lãi/lỗ bình quân</span><b>'+(qAvg==null?'—':pct(qAvg))+'</b><small class="muted">Một mẫu trung bình tăng/giảm bao nhiêu sau 5 phiên.</small></div>'+
 '<div><span class="muted tiny">Số lần có lãi</span><b>'+(qWin==null?'—':pct(qWin))+'</b><small class="muted">Tỷ lệ mẫu có giá sau 5 phiên cao hơn giá ghi nhận.</small></div>'+
 '<div><span class="muted tiny">So với VN-Index</span><b>'+(qEx==null?'—':pct(qEx))+'</b><small class="muted">Dương: tốt hơn chỉ số; âm: kém hơn chỉ số.</small></div></div>'+
 '<details style="margin:10px 0;padding:10px;border:1px solid var(--line);border-radius:10px"><summary><b>Giải thích các thông số bằng ngôn ngữ đơn giản</b></summary><div class="muted tiny" style="margin-top:8px;display:grid;gap:7px">'+
 '<div><b>Mẫu đủ hạn:</b> Số lần ghi nhận đã có đủ dữ liệu để nhìn kết quả sau số phiên tương ứng. Không phải số giao dịch thực tế.</div>'+
 '<div><b>TB giá:</b> Mức tăng/giảm trung bình của cổ phiếu từ ngày App lưu nhận định đến hết kỳ đo.</div>'+
 '<div><b>Tỷ lệ tăng:</b> Phần trăm số mẫu có giá tăng sau kỳ đo. Không nói lên mỗi lần lãi bao nhiêu.</div>'+
 '<div><b>Vượt VNI · TB:</b> Cổ phiếu tốt hơn hay kém hơn VN-Index trung bình bao nhiêu điểm phần trăm. Dương là tốt hơn chỉ số.</div>'+
 '<div><b>Chạm SL:</b> Giá thấp nhất trong kỳ đã chạm mức dừng lỗ mà App đề xuất. Đây là dấu hiệu rủi ro, không khẳng định lệnh đã khớp.</div>'+
 '<div><b>Chạm TP1:</b> Giá cao nhất trong kỳ đã chạm mục tiêu chốt lời đầu tiên. Không đồng nghĩa nhà đầu tư chắc chắn đã chốt được ở giá đó.</div>'+
 '<div><b>Chạm trailing:</b> Giá đã chạm ngưỡng dừng lỗ di động. Dùng để xem mức bảo vệ lãi/rủi ro có hợp lý không.</div>'+
 '<div><b>SL/TP cùng phiên:</b> Trong cùng một ngày, giá cao nhất chạm TP1 và giá thấp nhất chạm SL. Dữ liệu ngày không cho biết mức nào xảy ra trước nên App không tự đoán.</div>'+
 '<div><b>Momentum:</b> Cho biết giá cổ phiếu đang tăng hay giảm trong khoảng thời gian đo.</div>'+
 '<div><b>RS:</b> So sánh sức mạnh cổ phiếu với VN-Index. RS dương nghĩa là cổ phiếu khỏe hơn chỉ số trong cùng kỳ.</div>'+
 '<div><b>Wyckoff/VSA:</b> Nhãn hành vi giá và khối lượng như Spring, SOS, SOW. Đây là tín hiệu cần xác nhận, không phải dự báo chắc chắn.</div>'+
 '<div><b>Lưu ý:</b> Các lần ghi nhận của cùng một mã có thể chồng lấn; phí, thuế, trượt giá và khả năng khớp lệnh chưa được tính.</div></div></details>';
 report.innerHTML=quickRead+'<div class="between"><b>Đánh giá kiểm chứng · 90 ngày</b><span class="muted tiny">Dữ liệu gốc được giữ nguyên</span></div>'+
 '<div class="indicator" style="margin:10px 0"><div><span class="muted tiny">Bản ghi CP</span><b>'+total+'</b></div><div><span class="muted tiny">Mã riêng</span><b>'+syms.length+'</b></div><div><span class="muted tiny">Ngày dữ liệu</span><b>'+dates.length+'</b></div><div><span class="muted tiny">Mẫu đủ 5 phiên</span><b>'+complete5+'</b></div></div>'+
 '<h3>Hiệu quả theo thời gian</h3><div class="tablewrap"><table><thead><tr><th>Sau</th><th>Mẫu đủ hạn</th><th>TB giá</th><th>Tỷ lệ tăng</th><th>Vượt VNI · TB</th><th>Chạm SL</th><th>Chạm TP1</th><th>Chạm trailing</th><th>SL/TP cùng phiên</th></tr></thead><tbody>'+horizonRows+'</tbody></table></div>'+
 '<h3 style="margin-top:14px">Hiệu quả theo loại khuyến nghị · sau 5 phiên</h3><div class="tablewrap"><table><thead><tr><th>Khuyến nghị</th><th>Mẫu</th><th>TB giá</th><th>Tỷ lệ tăng</th><th>Vượt VNI · TB</th><th>Đúng hướng*</th></tr></thead><tbody>'+categoryRows+'</tbody></table></div>'+
 '<h3 style="margin-top:14px">Momentum & RS · sau 5 phiên</h3><div class="tablewrap"><table><thead><tr><th>Nhóm tín hiệu</th><th>Mẫu</th><th>TB giá</th><th>Tỷ lệ tăng</th><th>Vượt VNI · TB</th></tr></thead><tbody>'+factorRows+'</tbody></table></div>'+
 '<h3 style="margin-top:14px">Tín hiệu Wyckoff/VSA cụ thể · sau 5 phiên</h3><div class="tablewrap"><table><thead><tr><th>Tín hiệu đã lưu</th><th>Mẫu</th><th>TB giá</th><th>Tỷ lệ tăng</th><th>Vượt VNI · TB</th></tr></thead><tbody>'+signalRows+'</tbody></table></div>'+
 '<h3 style="margin-top:14px">Hiệu quả theo mã · sau 5 phiên</h3><div class="tablewrap"><table><thead><tr><th>Mã</th><th>Bản ghi</th><th>Đủ hạn</th><th>TB giá</th><th>Tỷ lệ tăng</th><th>Vượt VNI · TB</th></tr></thead><tbody>'+perSymbol+'</tbody></table></div>'+
 '<p class="muted tiny">*Đúng hướng chỉ áp dụng cho MUA (giá tăng) và BÁN/GIẢM (giá giảm); GIỮ, THEO DÕI và CHỜ XÁC NHẬN được báo cáo bằng lợi suất và mức vượt VNI, không gán nhãn đúng/sai. Vượt VNI chỉ tính khi có dữ liệu VN-Index cùng ngày gốc và đủ các ngày kết thúc tương ứng ('+benchmarkCoverage+' mẫu ở kỳ 5 phiên). Mẫu theo ngày của cùng một mã có thể chồng lấn, không độc lập. Chạm SL/TP dùng biên độ cao/thấp; nếu SL và TP1 cùng chạm trong một phiên thì đánh dấu chưa xác định thứ tự, không tự giả định kết quả. Chưa tính phí, thuế, trượt giá hoặc quy tắc khớp lệnh.</p>'+
 '<div class="notice">VN-Index gần nhất: '+(latest?(latest.dataDate||latest.date)+' · '+fmtPrice(latest.price)+' · '+esc(latest.recommendation?.action||''):'Chưa có bản ghi')+'</div>';
 if(status)status.textContent='Lưu cục bộ trên thiết bị này · '+all.length+' bản ghi · khóa duy nhất theo mã + ngày dữ liệu thị trường · tự xóa dữ liệu cũ hơn 90 ngày.';
}
function render(){fillAllSelects();renderDashboard();renderAnalysis();if($('portfolio')?.classList.contains('active')){renderPortfolio();$('budget').value=state.settings.budget||'';$('riskPct').value=state.settings.riskPct||2;}renderAlerts();renderLogs();if($('validation')?.classList.contains('active'))renderValidation();$('investorName').value=state.settings.investorName||'';$('vsaSensitivity').value=state.settings.sensitivity||'normal';$('apiEndpoint').value=state.settings.apiEndpoint||'';if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});}
function fillAllSelects(){['analysisSymbol','candleSymbol','pSymbol','aSymbol'].forEach(id=>fillSelect(id,id==='analysisSymbol'?state.selectedSymbol:undefined));if($('analysisSymbol')&&!state.stocks.some(s=>s.symbol===$('analysisSymbol').value))$('analysisSymbol').value=state.stocks[0]?.symbol||''}
function classifyWatchSignal(action){const a=String(action||'').toUpperCase();if(a.includes('MUA THĂM DÒ')||a==='MUA')return {kind:'buy',label:'TÍN HIỆU MUA',detail:'Có điểm mua thăm dò; kiểm tra kế hoạch và rủi ro.'};if(a.includes('CANH MUA'))return {kind:'watch',label:'CANH MUA',detail:'Chờ điều chỉnh/retest, chưa mua đuổi.'};if(a.includes('CHỐT DẦN'))return {kind:'risk',label:'CHỐT DẦN',detail:'Rà soát lãi và tỷ trọng.'};if(a.includes('THOÁT')||a.includes('BÁN GIẢM')||a.includes('HẠ TỶ TRỌNG')||a.includes('PHÁ ĐÁY'))return {kind:'risk',label:'CẢNH BÁO BÁN',detail:'Kiểm tra điều kiện vô hiệu luận điểm.'};return null;}
function renderWatchSignals(items){const card=$('watchSignalCard'),summary=$('watchSignalSummary'),list=$('watchSignalItems'),count=$('watchSignalCount');if(!card||!summary||!list||!count)return;const buys=items.filter(x=>x.signal?.kind==='buy'),watch=items.filter(x=>x.signal?.kind==='watch'),risks=items.filter(x=>x.signal?.kind==='risk');count.textContent=(buys.length+watch.length+risks.length)+' tín hiệu';summary.innerHTML='<span class="signal-count">🟢 '+buys.length+' tín hiệu mua</span><span class="signal-count">🟡 '+watch.length+' mã canh mua</span><span class="signal-count">🔴 '+risks.length+' cảnh báo bán</span>';const shown=[...buys,...watch,...risks];if(!shown.length){list.innerHTML='<div class="muted tiny">Chưa có tín hiệu mua hoặc cảnh báo hành động nổi bật. Tiếp tục theo dõi danh sách.</div>';return;}list.innerHTML=shown.map(x=>'<button type="button" class="watch-signal-item" data-signal-symbol="'+x.symbol+'"><span><b>'+x.symbol+'</b><small>'+x.action+'</small></span><span class="signal-pill '+(x.signal.kind==='watch'?'warn':x.signal.kind==='risk'?'warn':'')+'">'+x.signal.label+'</span></button>').join('');list.querySelectorAll('[data-signal-symbol]').forEach(b=>b.onclick=()=>{state.selectedSymbol=b.dataset.signalSymbol;fillAllSelects();renderDashboard();renderAnalysis();navigate('analysis')});}
function renderDashboard(){let list=$('stockList');list.innerHTML='';const watchSignals=[];state.stocks.forEach(s=>{let m=metrics(s.symbol),x=m.rawLast,an=analyze(s.symbol),decision=decisionAssessment(m,s.symbol),signal=classifyWatchSignal(decision.action),change=m.last&&m.prev?(m.last.close/m.prev.close-1)*100:null;if(signal)watchSignals.push({symbol:s.symbol,action:decision.action,signal});let div=document.createElement('div');div.className='stock'+(s.symbol===activeSymbol()?' selected':'');div.innerHTML=`<button class="watch-main" data-select-stock="${s.symbol}" aria-label="Phân tích ${s.symbol}"><strong>${s.symbol}</strong><small>Tổng KL ${x?fmt(x.volume):'—'}</small>${signal?'<span class="watch-buy-badge '+(signal.kind==='watch'||signal.kind==='risk'?'watch-buy-watch':'')+'">'+(signal.kind==='buy'?'● ':'')+signal.label+'</span>':''}</button><div class="watch-price"><b class="${m.last&&m.prev?(m.last.close>=m.prev.close?'green':'red'):''}">${x?fmtPrice(x.close):'—'}</b><small>Giá cuối</small></div><div class="watch-change"><b class="${change==null?'':change>=0?'green':'red'}">${change==null?'—':(change>0?'+':'')+pct(change)}</b><small>${m.last&&m.prev?(change>0?'+':'')+fmt(m.last.close-m.prev.close,2):'Chênh lệch'}</small></div><button class="watch-remove" type="button" data-remove-watch="${s.symbol}" title="Bỏ theo dõi ${s.symbol}" aria-label="Bỏ theo dõi ${s.symbol}">×</button>`;list.append(div)});renderWatchSignals(watchSignals);list.querySelectorAll('[data-select-stock]').forEach(b=>b.onclick=()=>{state.selectedSymbol=b.dataset.selectStock;fillAllSelects();renderDashboard();renderAnalysis();if(b.dataset.selectStock==='VNINDEX')navigate('analysis')});list.querySelectorAll('[data-remove-watch]').forEach(b=>b.onclick=()=>removeWatchlist(b.dataset.removeWatch));let value=0,pnl=0,cost=0;Object.entries(state.positions).forEach(([sym,p])=>{let x=metrics(sym).rawLast;if(x&&p.qty){value+=x.close*p.qty*1000;pnl+=(x.close-p.cost)*p.qty*1000;cost+=p.cost*p.qty*1000}});$('totalValue').textContent=fmt(value)+' đ';$('totalPnl').textContent=fmt(pnl)+' đ';$('totalPnl').className='metric '+(pnl>=0?'green':'red');$('pnlPct').textContent=cost?pct(pnl/cost*100)+' trên giá vốn':'Chưa đủ dữ liệu giá';$('watchCount').textContent=state.stocks.length;$('selectedExchange').textContent=state.stocks.find(s=>s.symbol===activeSymbol())?.exchange||'—';let an=analyze(activeSymbol()),m=an.m;$('quickAnalysis').className='notice '+an.tone;$('quickAnalysis').innerHTML=`<b>${an.label}</b><div style="margin-top:5px">${an.text}</div>`;$('quickIndicators').innerHTML=`<div><span class="muted tiny">MA10</span><b>${fmtPrice(m?.ma10)}</b></div><div><span class="muted tiny">RSI(14)</span><b>${m?.rsi==null?'—':fmt(m.rsi,1)}</b></div><div><span class="muted tiny">KL / TB20</span><b>${m?.last&&m.avgVol?fmt(m.last.volume/m.avgVol,2)+'×':'—'}</b></div>`;drawLine($('miniChart'),m?.a||[])}
function decisionAssessment(m,sym){
 const a=m?.a||[],x=m?.last,n=a.length;
 if(!x||n<50)return {action:'CHỜ DỮ LIỆU',tone:'warn',reason:'Cần tối thiểu 50 phiên hợp lệ để đánh giá xu hướng và hành vi giá/khối lượng.',plan:'Chưa đưa ra khuyến nghị mua/bán.',context:'Thiếu dữ liệu lịch sử.',confidence:'Thấp'};
 const rs=relativeStrengthMetrics(sym),rs20=rs.m20?.relative,rs60=rs.m60?.relative,rs120=rs.m120?.relative;
 const rsStrong=rs20!=null&&rs60!=null&&rs20>0&&rs60>0,rsWeak=rs20!=null&&rs60!=null&&rs20<0&&rs60<0&&(rs.m20?.stockReturn??0)<0;
 const momentumRS='Momentum 20/60/120: '+[rs.m20,rs.m60,rs.m120].map(v=>v?pct(v.stockReturn):'—').join(' / ')+' · RS vượt VNINDEX: '+[rs.m20,rs.m60,rs.m120].map(v=>v?pct(v.relative):'—').join(' / ')+' · RS Line: '+[rs.m20,rs.m60,rs.m120].map(v=>v?fmt(v.rsLine,1):'—').join(' / ')+'. '+(rsStrong?'Momentum và RS cùng tích cực, cổ phiếu đang mạnh hơn thị trường ở 20/60 phiên.':rsWeak?'Momentum ngắn hạn âm và RS 20/60 âm: cổ phiếu yếu hơn thị trường, tránh mua mới cho đến khi có cải thiện.':'Momentum/RS chưa đồng thuận hoặc chưa đủ dữ liệu; dùng như bộ lọc, không phải tín hiệu độc lập.');
 const cl=a.map(z=>+z.close),avg=v=>v.length?v.reduce((s,x)=>s+x,0)/v.length:null,ret=k=>n>k&&cl[n-1-k]>0?(x.close/cl[n-1-k]-1)*100:null;
 const r1=ret(21),r3=ret(63),r6=ret(126),r12=ret(252),ma20=sma(cl,20),ma50=sma(cl,50),ma200=sma(cl,200);
 const s20=ma20[n-1]!=null&&ma20[n-6]!=null?(ma20[n-1]/ma20[n-6]-1)*100:null,s50=ma50[n-1]!=null&&ma50[n-21]!=null?(ma50[n-1]/ma50[n-21]-1)*100:null,s200=ma200[n-1]!=null&&ma200[n-21]!=null?(ma200[n-1]/ma200[n-21]-1)*100:null;
 const a20=m.ma20!=null&&x.close>m.ma20,a50=m.ma50!=null&&x.close>m.ma50,a200=m.ma200!=null&&x.close>m.ma200;
 const longUp=a200&&s200>0,midUp=a50&&s50>0,shortUp=a20&&s20>0;
 const prior=a.slice(-21,-1),hi=Math.max(...prior.map(z=>+z.high)),lo=Math.min(...prior.map(z=>+z.low)),avgVol=avg(prior.map(z=>+z.volume||0)),vr=avgVol?x.volume/avgVol:null;
 const longWindow=a.slice(Math.max(0,n-(n>=400?504:252)),n-1),longLow=longWindow.length?Math.min(...longWindow.map(z=>+z.low)):null,longHigh=longWindow.length?Math.max(...longWindow.map(z=>+z.high)):null;
 const rangePosition=longLow!=null&&longHigh>longLow?Math.max(0,Math.min(1,(x.close-longLow)/(longHigh-longLow))):null;
 // Low-zone classification is based on position inside the full 1Y/2Y range, not a fixed distance from the absolute low.
 const nearLow=rangePosition!=null&&rangePosition<=.25,breakLow=x.close<lo,breakLong=longLow!=null&&x.close<longLow*.985&&vr>=1.5,breakHigh=x.close>hi;
 const pos=state.positions?.[sym]&&+state.positions[sym].qty>0?state.positions[sym]:null,holding=!!pos;
 const wy=analyze(sym),sig=(wy.signals||[]).join(' ').toLowerCase(),spring=sig.includes('spring'),sos=sig.includes('sos'),ut=sig.includes('upthrust'),sow=sig.includes('sow');
 const rebound=nearLow&&m.ma10!=null&&x.close>m.ma10&&m.rsi!=null&&m.rsi>=40;
 const trendScore=(longUp?2:a200?1:0)+(midUp?2:a50?1:0)+(shortUp?1:0)+(r3>0?1:0)+(r6>0?1:0);
 const structureScore=(spring?2:0)+(sos?2:0)-(ut?2:0)-(sow?2:0);
 const below10=m.ma10!=null&&x.close<m.ma10,below50=m.ma50!=null&&x.close<m.ma50,below200=m.ma200!=null&&x.close<m.ma200;
 const negative3=r3!=null&&r3<0,negative12=r12!=null&&r12<0;
 const hot=m.rsi!=null&&m.rsi>=75&&m.bbUp!=null&&x.close>m.bbUp;
 // Risk score measures weakness/exposure, not an automatic sell signal.
 const riskScore=Math.min(10,(below10?1:0)+(below50?2:0)+(below200?2:0)+(negative3?1:0)+(negative12?1:0)+(nearLow?1:0)+(breakLow&&vr>=1.2?1:0)+(breakLong?2:0)+(ut?1:0)+(sow?1:0)+(hot?1:0));
 const declining=a.slice(-5),downBars=declining.filter(z=>+z.close<+z.open),downVol=avg(downBars.map(z=>+z.volume||0));
 const volDry=vr!=null&&vr<.75,rangeNow=+x.high-+x.low,rangeAvg=avg(a.slice(-11,-1).map(z=>(+z.high)-(+z.low)));
 const supplyDry=nearLow&&volDry&&downBars.length>0&&downVol!=null&&downVol<avgVol;
 const bottomingStage=breakLong?'PHÁ ĐÁY DÀI HẠN':nearLow&&(rebound||supplyDry)?'NGHI VẤN TẠO ĐÁY':nearLow?'VÙNG GIÁ THẤP · CHỜ XÁC NHẬN':(spring?'SPRING ỨNG VIÊN':sos?'SOS ỨNG VIÊN':'CHƯA CÓ MẪU HÌNH TẠO ĐÁY');
 const riskLevel=riskScore>=7?'CAO':riskScore>=4?'TRUNG BÌNH CAO':riskScore>=2?'TRUNG BÌNH':'THẤP';
 let action='THEO DÕI',tone='warn',reason='',plan='';
 if(breakLong){action=holding?'CẢNH BÁO PHÁ ĐÁY · ĐÁNH GIÁ GIẢM VỊ THẾ':'ĐỨNG NGOÀI';tone='bad';reason='Giá đóng cửa thấp hơn đáy dài hạn tham chiếu trên 1,5% và khối lượng cao ít nhất 1,5 lần trung bình 20 phiên. Cần xác minh phá vỡ cấu trúc, không phải lệnh bán tự động.';plan='Quan sát 1–3 phiên xem giá có lấy lại vùng đáy không. Nếu không phục hồi và tiếp tục có cung mạnh, cân nhắc giảm tỷ trọng theo giới hạn rủi ro; không mặc định bán sạch ngay một phiên.';}
 else if(breakLow&&vr>=1.2&&sow){action=holding?'BÁN GIẢM / HẠ TỶ TRỌNG':'ĐỨNG NGOÀI';tone='bad';reason='Phá đáy 20 phiên đi cùng khối lượng tăng và ứng viên SOW: bằng chứng cung chiếm ưu thế.';plan='Nếu không lấy lại vùng hỗ trợ trong nhịp hồi kế tiếp, cân nhắc giảm một phần. Chỉ thoát toàn bộ khi luận điểm đầu tư bị vô hiệu hoặc vi phạm ngưỡng rủi ro cá nhân.';}
 else if(hot){action=holding?'CHỐT DẦN':'KHÔNG MUA ĐUỔI';tone='warn';reason='RSI ở vùng quá mua và giá vượt Bollinger Band trên; cảnh báo tăng nóng, chưa phải tín hiệu đảo chiều độc lập.';plan='Nếu có lãi hoặc tỷ trọng lớn, cân nhắc chốt từng phần; bảo vệ phần còn lại theo đáy gần nhất/MA20.';}
 else if(nearLow){action=holding?(rebound?'GIỮ · THEO DÕI HỒI PHỤC':'GIỮ THẬN TRỌNG · THEO DÕI TẠO ĐÁY'):(rebound?'THEO DÕI HỒI PHỤC':'THEO DÕI TẠO ĐÁY');tone=rebound?'good':'warn';reason='Giá nằm trong 12% tính từ đáy thấp nhất của '+(n>=400?'khoảng 2 năm':'khoảng 1 năm')+'. Không kết luận Markdown chỉ vì MA50/MA200 yếu. '+(rebound?'Giá đứng trên MA10 và RSI cải thiện: dấu hiệu hồi phục sớm, chưa xác nhận uptrend.':'Chưa có xác nhận hồi phục đủ mạnh; cần theo dõi cung-cầu và đáy sau.');plan='Không bán hết chỉ vì MA50 dưới MA200. Theo dõi khả năng giữ đáy, đáy sau cao hơn, phiên tăng có cầu và retest với khối lượng co lại.';}
 else if(trendScore>=6&&!ut&&!sow&&!rsWeak){action=holding?'GIỮ · THEO DÕI RETEST':'CANH MUA KHI ĐIỀU CHỈNH';tone='good';reason='Xu hướng đa khung tích cực ('+trendScore+'/8), trung và dài hạn ủng hộ; chưa có dấu hiệu cung mạnh rõ ràng.';plan='Không mua đuổi. Chờ retest MA20/vùng breakout với khối lượng co lại, giải ngân từng phần.';}
 else if(breakHigh&&vr>=1.2&&x.close>x.open&&!rsWeak){action=holding?'GIỮ · THEO DÕI RETEST':'MUA THĂM DÒ';tone='good';reason='Giá đóng vượt đỉnh 20 phiên với nến tăng và khối lượng trên trung bình; cần phiên sau xác nhận.';plan='Chờ giá giữ vùng breakout hoặc retest thành công; tránh mua đuổi.';}
 else if(holding&&trendScore<=1&&riskScore>=2){action='CẢNH BÁO · ĐÁNH GIÁ GIẢM TỶ TRỌNG';tone='warn';reason='Xu hướng đa khung yếu và có thêm bằng chứng rủi ro, nhưng chưa đủ điều kiện thoát toàn bộ.';plan='Đối chiếu hỗ trợ, giá vốn, tỷ trọng và luận điểm đầu tư. Chỉ giảm khi hỗ trợ bị xác nhận phá vỡ hoặc rủi ro vượt giới hạn đã đặt.';}
 else if(holding){action='GIỮ · THEO DÕI';tone='warn';reason='Xu hướng, cấu trúc Wyckoff và khối lượng chưa đồng thuận; chưa có bằng chứng đủ mạnh để mua thêm hoặc thoát toàn bộ.';plan='Giữ nếu luận điểm trung hạn còn nguyên; theo dõi hỗ trợ, MA50 và phản ứng khối lượng ở phiên giảm.';}
 else{action='CHỜ XÁC NHẬN';tone='warn';reason='Tín hiệu xu hướng, cấu trúc và khối lượng chưa đồng thuận.';plan='Chờ Spring/Test, SOS hoặc breakout được xác nhận; ưu tiên điểm mua có mức vô hiệu luận điểm rõ ràng.';}
 const performance='1 tháng '+(r1==null?'—':pct(r1))+' · 3 tháng '+(r3==null?'—':pct(r3))+' · 6 tháng '+(r6==null?'—':pct(r6))+' · 12 tháng '+(r12==null?'—':pct(r12));
 const context=momentumRS+' Lớn: '+(longUp?'tích cực':a200?'trên MA200, độ dốc chưa xác nhận':'yếu/chưa xác nhận')+' · Trung hạn: '+(midUp?'tích cực':a50?'trên MA50, độ dốc chưa xác nhận':'yếu')+' · Ngắn hạn: '+(shortUp?'tích cực':a20?'trên MA20, độ dốc chưa xác nhận':'yếu')+'. '+performance+'.';
 const structure=(rsStrong?'Momentum/RS đồng thuận tích cực. ':rsWeak?'Momentum/RS yếu, hạn chế mua mới. ':'Momentum/RS chưa đồng thuận. ')+(spring?'Spring ứng viên; cần Test. ':'')+(sos?'SOS ứng viên; cần LPS/retest. ':'')+(ut?'Upthrust ứng viên. ':'')+(sow?'SOW ứng viên. ':'')||'Chưa phát hiện sự kiện Wyckoff/VSA nổi bật.';
 const volume='Khối lượng phiên cuối / TB 20 phiên trước: '+(vr==null?'—':fmt(vr,2)+'×')+(m.sparseTrading?' · Giao dịch thưa, cần thận trọng khi diễn giải.':'');
 const levels='Đỉnh/đáy 20 phiên trước: '+fmtPrice(hi)+' / '+fmtPrice(lo)+' · đáy dài hạn tham chiếu: '+fmtPrice(longLow);
 const costInfo=pos?'Vị thế '+fmt(pos.qty)+' cp, giá vốn '+fmtPrice(pos.cost)+'. Lãi/lỗ theo giá vốn: '+(pos.cost>0?pct((x.close/pos.cost-1)*100):'—')+'.':'Chưa ghi nhận vị thế.';
 const invalid=breakLong?'Lấy lại vùng đáy dài hạn trong vài phiên sẽ làm suy yếu cảnh báo phá đáy.':nearLow?'Đóng cửa phá đáy dài hạn kèm khối lượng lớn sẽ làm mất luận điểm tạo đáy.':trendScore>=6?'Đóng cửa dưới MA50 và phá hỗ trợ với khối lượng cao làm suy yếu xu hướng tích cực.':'Đánh giá lại khi có Spring/Test, SOS, Upthrust/SOW hoặc phá hỗ trợ/kháng cự kèm khối lượng.';
 return {action,tone,reason,plan,context,structure,momentumRS,volume,levels,costInfo,invalid,confidence:n<200?'Thấp':(n<400||(!spring&&!sos&&!ut&&!sow&&trendScore<=2)?'Trung bình thấp':'Trung bình'),scores:'Xu hướng '+trendScore+'/8 · Cấu trúc '+(structureScore>0?'+':'')+structureScore+' · Rủi ro '+riskScore+'/10 ('+riskLevel+')',bottomingStage,riskLevel,rangePosition,performance,trendScore,structureScore,riskScore};
}

function renderVniAssessment(m,sym){
 const card=$('vniAssessment');if(!card)return;if(sym!=='VNINDEX'){card.hidden=true;return}card.hidden=false;
 const a=m?.a||[],n=a.length,x=m?.last,prev=m?.prev,cl=a.map(z=>+z.close),ret=k=>n>k&&cl[n-1-k]>0?(cl[n-1]/cl[n-1-k]-1)*100:null;
 const high=k=>a.length>=k?Math.max(...a.slice(-k).map(z=>+z.high)):null,low=k=>a.length>=k?Math.min(...a.slice(-k).map(z=>+z.low)):null;
 const short=ret(20),mid=ret(60),long=ret(120),daily=prev&&x?(x.close/prev.close-1)*100:null,volRatio=m?.volumeRatio,up10=m?.ma10!=null&&x?.close>m.ma10,up50=m?.ma50!=null&&x?.close>m.ma50,up200=m?.ma200!=null&&x?.close>m.ma200;
 const tone=up10&&up50?'good':!up10&&!up50?'bad':'warn',label=up10&&up50?'HỒI PHỤC / TÍCH CỰC':!up10&&!up50?'YẾU / THẬN TRỌNG':'ĐANG GIẰNG CO';
 const dayText=x?(x.is_intraday?'Đang giao dịch · Snapshot tạm':'Phiên đóng cửa · '+x.date):'Chưa có dữ liệu phiên';
 const breadth='Độ rộng thị trường: chưa có dữ liệu tăng/giảm toàn sàn trong snapshot hiện tại.';
 const session=x?(daily==null?'Chưa đủ phiên so sánh.':(daily>=0?'Tăng ':'Giảm ')+pct(daily)+' trong phiên; khối lượng '+(volRatio==null?'chưa đủ mẫu':fmt(volRatio,2)+'× trung bình 20 phiên')+'.'):'Chưa có dữ liệu.';
 const shortTxt=short==null?'Chưa đủ 20 phiên.':(short>=0?'Tăng ':'Giảm ')+pct(short)+' trong 20 phiên; '+(up10?'giá trên MA10':'giá dưới MA10')+'.';
 const midTxt=mid==null?'Chưa đủ 60 phiên.':(mid>=0?'Tăng ':'Giảm ')+pct(mid)+' trong 60 phiên; '+(up50?'giá trên MA50':'giá dưới MA50')+'.';
 const longTxt=long==null?'Chưa đủ 120 phiên.':(long>=0?'Tăng ':'Giảm ')+pct(long)+' trong 120 phiên; '+(up200?'trên MA200':'dưới MA200')+'.';
 const wy=analyze('VNINDEX'),wyText=(wy?.signals||[]).slice(0,2).join(' ')||wy?.text||'Wyckoff/VSA chưa có tín hiệu rõ.';
 const support=low(20),resistance=high(20),action=up10&&up50&&mid>0?'Ưu tiên cổ phiếu khỏe hơn VNI; mua từng phần khi retest giữ hỗ trợ.':!up10&&!up50?'Giữ tỷ trọng thận trọng, tránh mua đuổi; chờ VNI lấy lại MA10/MA50.':'Giải ngân chọn lọc, chờ xác nhận bằng thanh khoản và cấu trúc đỉnh đáy.';
 card.innerHTML='<div class="between"><h3>Nhận định chung VN-Index</h3><span class="position-signal '+tone+'">'+label+'</span></div><div class="muted tiny">'+dayText+'</div><div class="vni-periods"><div><b>Phiên hiện tại</b><p>'+session+'</p></div><div><b>Ngắn hạn</b><p>'+shortTxt+'</p></div><div><b>Trung hạn</b><p>'+midTxt+'</p></div><div><b>Dài hạn</b><p>'+longTxt+'</p></div></div><div class="notice">Hỗ trợ 20 phiên: <b>'+fmtPrice(support)+'</b> · Kháng cự 20 phiên: <b>'+fmtPrice(resistance)+'</b><br>'+breadth+'<br><b>Wyckoff/VSA:</b> '+wyText+'<br><b>Hành động:</b> '+action+'</div><small class="muted">Tự động dựa trên dữ liệu có trong app; không có dữ liệu độ rộng thì không suy đoán. Nhận định là kịch bản, không phải dự báo chắc chắn.</small>';
}

function wyckoffSignalType(analysis){
 const text=[analysis?.label||'',...(analysis?.signals||[])].join(' ').toUpperCase();
 if(/SPRING/.test(text))return 'SPRING';
 if(/UPTHRUST|\bUTAD?\b/.test(text))return 'UPTHRUST';
 if(/\bSOS\b/.test(text))return 'SOS';
 if(/\bSOW\b/.test(text))return 'SOW';
 return null;
}
function updateWyckoffEventLedger(sym,analysis,m){
 if(!sym||!m?.last?.date||m.last.is_intraday)return;
 const rows=(m.a||[]).filter(x=>!x.is_intraday&&x.date).sort((a,b)=>a.date.localeCompare(b.date));
 if(!rows.length)return;
 if(!Array.isArray(state.wyckoffEvents))state.wyckoffEvents=[];
 const current=rows[rows.length-1],type=wyckoffSignalType(analysis);
 // First advance existing events using each newly available completed session.
 state.wyckoffEvents.forEach(event=>{
  if(event.symbol!==sym||event.status!=='WAITING')return;
  const later=rows.filter(x=>x.date>event.date&&!event.processedDates?.includes(x.date));
  later.forEach(bar=>{
   if(event.status!=='WAITING')return;
   event.processedDates=event.processedDates||[];
   event.processedDates.push(bar.date);
   event.sessionsObserved=(event.sessionsObserved||0)+1;
   const close=+bar.close,high=+bar.high,low=+bar.low;
   let outcome=null,reason='';
   if(event.type==='SPRING'){
    if(close<event.low){outcome='FAILED';reason='Đóng cửa dưới đáy nến Spring.'}
    else if(close>event.close&&low>=event.low){outcome='CONFIRMED';reason='Giữ được đáy Spring và đóng cửa cao hơn phiên phát hiện.'}
   }else if(event.type==='UPTHRUST'){
    if(close>event.high){outcome='FAILED';reason='Đóng cửa vượt đỉnh nến Upthrust.'}
    else if(close<event.close){outcome='CONFIRMED';reason='Giá suy yếu và đóng cửa thấp hơn phiên Upthrust.'}
   }else if(event.type==='SOS'){
    if(close<event.low){outcome='FAILED';reason='Đóng cửa dưới đáy nến SOS.'}
    else if(close>event.high){outcome='CONFIRMED';reason='Giá tiếp diễn và vượt đỉnh nến SOS.'}
   }else if(event.type==='SOW'){
    if(close>event.high){outcome='FAILED';reason='Đóng cửa vượt đỉnh nến SOW.'}
    else if(close<event.low){outcome='CONFIRMED';reason='Giá tiếp diễn và phá đáy nến SOW.'}
   }
   if(outcome){event.status=outcome;event.resolvedDate=bar.date;event.resolution=reason;event.resolutionClose=close;return}
   if(event.sessionsObserved>=5){event.status='EXPIRED';event.resolvedDate=bar.date;event.resolution='Chưa có xác nhận hoặc vô hiệu trong 5 phiên theo dõi.'}
  });
 });
 // Keep the first observation immutable; repeated renders never create duplicates.
 if(type){
  const id=sym+'|'+type+'|'+current.date;
  if(!state.wyckoffEvents.some(e=>e.id===id)){
   state.wyckoffEvents.push({id,symbol:sym,type,date:current.date,status:'WAITING',open:+current.open,high:+current.high,low:+current.low,close:+current.close,volume:+current.volume,volumeRatio:m.volumeRatio??null,sessionsObserved:0,processedDates:[],resolvedDate:null,resolution:'',capturedAt:new Date().toISOString()});
  }
 }
 // Retain 180 days of event history; this is separate from the 90-day forward-validation snapshots.
 const cutoff=new Date();cutoff.setDate(cutoff.getDate()-180);const min=cutoff.toISOString().slice(0,10);
 state.wyckoffEvents=state.wyckoffEvents.filter(e=>e.date>=min);
 save();
}
function renderWyckoffEventLedger(sym){
 const host=$('wyckoffEventLedger');if(!host)return;
 const events=(state.wyckoffEvents||[]).filter(e=>e.symbol===sym).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,12);
 const label={SPRING:'Spring',UPTHRUST:'Upthrust',SOS:'SOS',SOW:'SOW'};
 const status={WAITING:'ĐANG THEO DÕI',CONFIRMED:'ĐÃ XÁC NHẬN',FAILED:'THẤT BẠI',EXPIRED:'HẾT HIỆU LỰC'};
 const tone={WAITING:'warn',CONFIRMED:'good',FAILED:'bad',EXPIRED:''};
 if(!events.length){host.innerHTML='<p class="muted tiny">Chưa có sự kiện Wyckoff được ghi nhận. Sự kiện mới sẽ được lưu khi có nến ngày hoàn chỉnh và app nhận diện ứng viên.</p>';return}
 host.innerHTML='<div class="muted tiny">Lưu cục bộ trên thiết bị · giữ tối đa 180 ngày · mỗi sự kiện được ghi một lần theo mã, loại tín hiệu và ngày phát hiện.</div>'+events.map(e=>'<div class="notice '+(tone[e.status]||'')+'" style="margin-top:8px"><div class="between"><b>'+label[e.type]+'</b><span class="tag '+(tone[e.status]||'')+'">'+status[e.status]+'</span></div><div class="tiny muted">Phát hiện '+e.date+' · '+e.sessionsObserved+' phiên theo dõi · Giá đóng cửa '+fmtPrice(e.close)+'</div><p class="tiny">'+(e.resolution||'Đang chờ phiên sau để đánh giá xác nhận / thất bại.')+'</p>'+(e.resolvedDate?'<div class="tiny muted">Kết thúc: '+e.resolvedDate+'</div>':'')+'</div>').join('');
}
function renderAnalysis(){let sym=activeSymbol();if(!sym)return;let an=analyze(sym),m=an.m,decision=decisionAssessment(m,sym);updateWyckoffEventLedger(sym,an,m);renderWyckoffEventLedger(sym);if($('sessionRead'))$('sessionRead').innerHTML=sessionAnalysis(m)+(m?.last?.is_intraday?'<div class="notice warn" style="margin-top:8px"><b>NẾN TẠM TRONG PHIÊN</b> · Dữ liệu Snapshot chưa phải giá đóng cửa. Tín hiệu Wyckoff/VSA chỉ là ứng viên và có thể thay đổi trước khi kết thúc phiên.</div>':m?.sparseTrading?'<div class="notice warn" style="margin-top:8px"><b>DỮ LIỆU GIAO DỊCH THƯA</b> · Khoảng cách trung vị giữa các phiên là '+m.medianGap+' ngày lịch. Chỉ báo tính theo phiên có giao dịch, không phải ngày lịch.</div>':'');const signalDefs=[{key:'Spring',tone:'good',desc:'Rũ thủng hỗ trợ rồi đóng trở lại; cần Test hoặc giữ hỗ trợ ở 1–3 phiên sau.'},{key:'SOS',tone:'good',desc:'Nến tăng rộng, đóng gần cao và volume cao; cần giữ vùng breakout hoặc có LPS.'},{key:'Upthrust',tone:'bad',desc:'Vượt kháng cự nhưng đóng lại bên dưới; cần xác nhận thất bại breakout.'},{key:'SOW',tone:'bad',desc:'Nến giảm rộng, đóng gần đáy và phá hỗ trợ; theo dõi nhịp hồi yếu.'},{key:'Stopping Volume',tone:'good',desc:'Volume đột biến, spread hẹp, đóng nửa trên; chỉ là hấp thụ tiềm năng sau nhịp giảm.'},{key:'No Supply',tone:'good',desc:'Nến giảm hẹp, volume thấp; cần phiên tăng xác nhận và đúng vị trí trong xu hướng.'},{key:'No Demand',tone:'bad',desc:'Nến tăng hẹp, volume thấp; cảnh báo khi hồi dưới kháng cự và có phiên giảm xác nhận.'}];const signalText=(an.signals||[]).join(' ');const board=$('signalBoard');if(board)board.innerHTML=signalDefs.map(d=>{const active=signalText.toLowerCase().includes(d.key.toLowerCase())||an.label.toLowerCase().includes(d.key.toLowerCase());return `<div class="signal-tile ${d.tone} ${active?'active':''}"><b>${d.key}<span class="signal-state">${active?'ỨNG VIÊN':'CHƯA PHÁT HIỆN'}</span></b><p>${active?(an.signals||[]).find(t=>t.toLowerCase().includes(d.key.toLowerCase()))||d.desc:d.desc}</p></div>`}).join('');$('analysisIndicators').innerHTML=`<div><span class="muted tiny">Đóng cửa</span><b>${fmtPrice(m?.last?.close)}</b></div><div><span class="muted tiny">MA10 / MA20</span><b>${fmtPrice(m?.ma10)} / ${fmtPrice(m?.ma20)}</b></div><div><span class="muted tiny">MA50 / MA200</span><b>${fmtPrice(m?.ma50)} / ${fmtPrice(m?.ma200)}</b></div><div><span class="muted tiny">RSI(14)</span><b>${m?.rsi==null?'—':fmt(m.rsi,1)}</b></div><div><span class="muted tiny">KL / TB20</span><b>${m?.last&&m.avgVol?fmt(m.last.volume/m.avgVol,2)+'×':'—'}</b></div>`;const rs=relativeStrengthMetrics(sym);const rsItem=(label,x)=>`<div><span class="muted tiny">${label}</span><b>${x!=null&&Number.isFinite(+x)?fmt(x,2)+'%':'—'}</b></div>`;const rsLineItem=(label,x)=>`<div><span class="muted tiny">${label}</span><b>${x!=null&&Number.isFinite(+x)?fmt(x,2):'—'}</b></div>`;if($('relativeStrengthRead'))$('relativeStrengthRead').innerHTML='<div class="between"><b>Momentum & sức mạnh so với VN-Index</b><span class="tiny muted">'+(rs.lastDate?'Đến '+rs.lastDate:'Chưa có dữ liệu')+'</span></div><div class="indicator" style="margin-top:8px">'+rsItem('Momentum 20 phiên',rs.m20?.stockReturn)+rsItem('Momentum 60 phiên',rs.m60?.stockReturn)+rsItem('Momentum 120 phiên',rs.m120?.stockReturn)+rsItem('RS 20 phiên · vượt VNI',rs.m20?.relative)+rsItem('RS 60 phiên · vượt VNI',rs.m60?.relative)+rsItem('RS 120 phiên · vượt VNI',rs.m120?.relative)+rsLineItem('RS Line 20 · mốc 100',rs.m20?.rsLine)+rsLineItem('RS Line 60 · mốc 100',rs.m60?.rsLine)+rsLineItem('RS Line 120 · mốc 100',rs.m120?.rsLine)+'</div><p class="muted tiny" style="margin:8px 0 0">RS = hiệu suất cổ phiếu trừ hiệu suất VN-Index (điểm %). RS Line = tỷ lệ giá cổ phiếu/VN-Index, quy đổi mốc 100 tại đầu kỳ. Tính trên ngày giao dịch trùng nhau; dữ liệu thiếu không được nội suy.</p>';;$('vsaRead').className='notice '+an.tone;$('vsaRead').innerHTML='<b>'+an.label+'</b><p>'+an.text+'</p>'+advancedAnalysis(m);if($('decisionRead')){
 $('decisionRead').className='notice '+decision.tone;
 $('decisionRead').innerHTML='<div class="between"><b class="analysis-decision-main">'+decision.action+'</b><span class="tiny muted">'+(state.positions?.[sym]?.qty?'Đang có vị thế':'Chưa có vị thế')+'</span></div><p class="analysis-decision-plan"><b>Việc nên làm:</b> '+decision.plan+'</p><details><summary>Xem lý do và điều kiện đánh giá lại</summary><p>'+decision.reason+'</p><p><b>Xu hướng đa khung:</b> '+(decision.context||'')+'</p><p><b>Momentum & RS:</b> '+(decision.momentumRS||'Chưa đủ dữ liệu')+'</p><p><b>Wyckoff/VSA:</b> '+(decision.structure||'')+'</p><p>'+decision.volume+' · '+decision.levels+'</p><p><b>Điểm thành phần:</b> '+(decision.scores||'—')+' · <b>Độ tin cậy:</b> '+(decision.confidence||'—')+'</p><p><b>Trạng thái vùng đáy:</b> '+(decision.bottomingStage||'Chưa xác định')+' · <b>Mức rủi ro:</b> '+(decision.riskLevel||'Chưa xác định')+'</p><p class="muted tiny"><b>Vị thế:</b> '+(decision.costInfo||'')+'</p><p class="muted tiny"><b>Điều kiện đánh giá lại:</b> '+decision.invalid+'</p>'+riskSummaryHTML(m,sym,state.positions?.[sym])+'<p class="muted tiny">Điểm số là công cụ sàng lọc, không phải xác suất thắng. Với UPCOM giao dịch thưa, chỉ báo tính theo phiên có giao dịch.</p></details>';
}let last=m?.last;$('levelsRead').innerHTML=last?`<div class="indicator"><div><span class="muted tiny">Đỉnh 20 phiên</span><b>${fmtPrice(Math.max(...m.a.slice(-20).map(x=>x.high)))}</b></div><div><span class="muted tiny">Đáy 20 phiên</span><b>${fmtPrice(Math.min(...m.a.slice(-20).map(x=>x.low)))}</b></div><div><span class="muted tiny">Bollinger</span><b>${fmtPrice(m.bbLow)}–${fmtPrice(m.bbUp)}</b></div></div><p class="muted tiny">Mốc tham khảo từ 20 phiên gần nhất. Khối lượng sử dụng dữ liệu khớp lệnh thô, chưa điều chỉnh theo sự kiện doanh nghiệp.</p>`:'Chưa có dữ liệu.';const lt=$('longTrend');if(lt){const arr=m?.a||[],n=arr.length,cl=arr.map(x=>+x.close),ret=p=>n>p?(cl[n-1]/cl[n-1-p]-1)*100:null,ma200=chartSMA(cl,200),now=ma200[n-1],prev=ma200[n-21],slope=now!=null&&prev!=null?now>prev:null,above50=m?.ma50!=null&&m.last?.close>m.ma50,above200=now!=null&&m.last?.close>now,label=n<200?'Chưa đủ 200 phiên để đánh giá dài hạn':above50&&above200&&slope?'Xu hướng dài hạn tích cực':!above50&&!above200&&slope===false?'Xu hướng dài hạn tiêu cực':'Xu hướng dài hạn trung tính / chuyển pha';lt.innerHTML='<b>Xu hướng dài hạn · '+(arr[0]?.date||'—')+' → '+(arr[n-1]?.date||'—')+'</b><p>'+label+'</p><div class="row tiny"><span>3 tháng: <b>'+fmt(ret(63),2)+'%</b></span><span>6 tháng: <b>'+fmt(ret(126),2)+'%</b></span><span>12 tháng: <b>'+fmt(ret(252),2)+'%</b></span></div><div class="muted tiny">MA50: '+fmtPrice(m?.ma50)+' · MA200: '+fmtPrice(now)+' · Độ dốc MA200 20 phiên: '+(slope===null?'chưa đủ dữ liệu':slope?'tăng':'giảm')+'. Tính theo phiên có giao dịch.</div>';}renderVniAssessment(m,sym);drawProfessionalChart($('priceChart'),m?.a||[])}let chartRange='3M';let chartInterval='D';let chartView={count:null,endOffset:0};let chartPointers=new Map();let chartDrag=null;let chartPinch=null;
function chartSMA(values,period){return values.map((_,i)=>i+1<period?null:values.slice(i-period+1,i+1).reduce((s,v)=>s+v,0)/period)}
function chartRSI(values,period=14){return rsi(values,period)}
function chartEMA(values,period){const k=2/(period+1),out=Array(values.length).fill(null);let seed=[],prev=null;for(let i=0;i<values.length;i++){const v=values[i];if(v==null||!Number.isFinite(v)){continue}if(prev==null){seed.push(v);if(seed.length===period){prev=seed.reduce((s,x)=>s+x,0)/period;out[i]=prev}}else{prev=v*k+prev*(1-k);out[i]=prev}}return out}
function chartOptions(){try{return JSON.parse(localStorage.getItem('vsl_chart_options')||'{}')}catch(e){return {}}}
function wyckoffMarker(z,prior){if(!z||!prior||prior.length<20)return null;const ph=Math.max(...prior.map(q=>+q.high)),pl=Math.min(...prior.map(q=>+q.low)),avgVol=prior.reduce((s,q)=>s+(+q.volume||0),0)/prior.length,avgSpread=prior.reduce((s,q)=>s+Math.max(0,+q.high- +q.low),0)/prior.length,spread=Math.max(0,+z.high- +z.low),pos=spread?(+z.close- +z.low)/spread:.5,vr=avgVol?(+z.volume||0)/avgVol:0,wide=avgSpread>0&&spread>=avgSpread*1.2,highVol=vr>=1.25;if(+z.low<pl&&+z.close>pl&&pos>.55)return {code:'SP',name:'Spring',tone:'good',color:'#16a879',detail:'Xuyên hỗ trợ rồi đóng cửa trở lại phía trên'};if(+z.high>ph&&+z.close<ph&&pos<.6)return {code:'UT',name:'Upthrust',tone:'bad',color:'#dc5365',detail:'Vượt kháng cự nhưng đóng cửa trở lại bên dưới'};if(+z.close>+z.open&&pos>=.75&&wide&&highVol&&+z.close>ph)return {code:'SOS',name:'SOS',tone:'good',color:'#16a879',detail:'Nến tăng rộng, đóng gần cao nhất, volume cao và vượt đỉnh'};if(+z.close<+z.open&&pos<=.25&&wide&&highVol&&+z.close<pl)return {code:'SOW',name:'SOW',tone:'bad',color:'#dc5365',detail:'Nến giảm rộng, đóng gần thấp nhất, volume cao và thủng đáy'};return null}
function chartDefaultCount(length){
 let base=length;
 if(chartInterval==='M'||chartInterval==='W'||chartInterval==='D')base=length;
 const minimum=chartInterval==='M'?1:(chartInterval==='W'?2:10);
 return Math.max(minimum,Math.min(length,base||length));
}
function chartParseDate(value){
 const s=String(value??'').trim();
 let m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
 if(m)return new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
 m=s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/);
 if(m)return new Date(Date.UTC(+m[3],+m[2]-1,+m[1]));
 const d=new Date(s);
 return Number.isFinite(d.getTime())?new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())):null;
}
function chartSeries(source){
 const all=Array.isArray(source)?source:[];
 if(chartInterval==='D')return all;
 const dated=all.map(z=>({z,d:chartParseDate(z.date)})).filter(x=>x.d&&Number.isFinite(+x.z.close)&&Number.isFinite(+x.z.open)&&Number.isFinite(+x.z.high)&&Number.isFinite(+x.z.low)).sort((x,y)=>x.d-y.d);
 const groups=new Map();
 dated.forEach(({z,d})=>{
  let key;
  if(chartInterval==='W'){
   const monday=new Date(d);monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));
   key=monday.toISOString().slice(0,10);
  }else key=d.toISOString().slice(0,7)+'-01';
  let g=groups.get(key);
  if(!g)groups.set(key,g={date:key,open:+z.open,high:+z.high,low:+z.low,close:+z.close,volume:Number(z.volume)||0});
  else{g.high=Math.max(g.high,+z.high);g.low=Math.min(g.low,+z.low);g.close=+z.close;g.volume+=Number(z.volume)||0}
 });
 return [...groups.values()].sort((x,y)=>x.date.localeCompare(y.date));
}
function chartVisibleSeries(source){
 const all=Array.isArray(source)?source:[],valid=all.filter(z=>{
  const d=chartParseDate(z.date);
  return d&&['open','high','low','close'].every(k=>Number.isFinite(+z[k]))&&+z.high>=+z.low;
 }).sort((a,b)=>chartParseDate(a.date)-chartParseDate(b.date));
 if(String(chartRange).toUpperCase()==='ALL'||!valid.length)return valid;
 const months=chartRange==='1M'?1:chartRange==='3M'?3:chartRange==='6M'?6:chartRange==='1Y'?12:0;
 if(!months)return valid;
 const last=chartParseDate(valid[valid.length-1].date),cutoff=new Date(last);
 const day=cutoff.getUTCDate();
 cutoff.setUTCDate(1);
 cutoff.setUTCMonth(cutoff.getUTCMonth()-months);
 const lastDay=new Date(Date.UTC(cutoff.getUTCFullYear(),cutoff.getUTCMonth()+1,0)).getUTCDate();
 cutoff.setUTCDate(Math.min(day,lastDay));
 return valid.filter(z=>chartParseDate(z.date)>=cutoff);
}
function chartDateLabel(value){
 const s=String(value||'');
 if(chartInterval==='M')return s.slice(5,7)+'/'+s.slice(0,4);
 if(s.length>=10)return s.slice(8,10)+'/'+s.slice(5,7);
 return s;
}
function drawProfessionalChart(canvas,all){
 drawMomentumRS($('momentumRSChart'),$('analysisSymbol')?.value||'DHC');
 all=chartVisibleSeries(chartSeries(all));
 if(!canvas)return;
 const opt={ma10:true,ma20:true,ma50:true,bb:false,volume:true,rsi:true,macd:false,wyckoff:true,levels:false,...chartOptions()};
 canvas.style.height=(430+['volume','rsi','macd'].filter(k=>opt[k]).length*65)+'px';
 const panels=['volume','rsi','macd'].filter(k=>opt[k]),h=canvas.clientHeight||560,w=canvas.clientWidth||340,dpr=window.devicePixelRatio||1;
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
 const css=getComputedStyle(document.documentElement),cv=k=>css.getPropertyValue(k).trim();const C={grid:cv('--line')||'#263951',muted:cv('--muted')||'#95a6bd',up:cv('--green')||'#20bd8b',down:cv('--red')||'#f06478',ma10:'#d69e22',ma20:'#3987d7',ma50:'#9a76cf',bb:cv('--muted')||'#8b9bad',rsi:'#b17bd4',macd:'#279b7c'};
 if(!all.length){c.fillStyle=C.muted;c.font='13px system-ui';c.fillText('Chưa có dữ liệu OHLCV',14,h/2);return}
 const count=Math.max(chartInterval==='M'?1:chartInterval==='W'?2:10,Math.min(all.length,chartView.count||chartDefaultCount(all.length))),end=Math.max(count,all.length-(chartView.endOffset||0)),start=Math.max(0,end-count),data=all.slice(start,end),closes=all.map(x=>+x.close),highs=all.map(x=>+x.high),lows=all.map(x=>+x.low);
 const ma10=chartSMA(closes,10),ma20=chartSMA(closes,20),ma50=chartSMA(closes,50),ma200=chartSMA(closes,200),rsi=chartRSI(closes);
 const bbMid=chartSMA(closes,20),bbUp=closes.map((_,i)=>{if(i<19)return null;const v=closes.slice(i-19,i+1),m=bbMid[i],sd=Math.sqrt(v.reduce((s,x)=>s+(x-m)**2,0)/20);return m+2*sd}),bbLow=closes.map((_,i)=>{if(i<19)return null;const v=closes.slice(i-19,i+1),m=bbMid[i],sd=Math.sqrt(v.reduce((s,x)=>s+(x-m)**2,0)/20);return m-2*sd});
 const ema12=chartEMA(closes,12),ema26=chartEMA(closes,26),macd=closes.map((_,i)=>ema12[i]==null||ema26[i]==null?null:ema12[i]-ema26[i]),signal=chartEMA(macd,9),hist=macd.map((v,i)=>v==null||signal[i]==null?null:v-signal[i]);
 const left=49,right=48,top=22,bottom=22,usable=Math.max(220,h-top-bottom),priceH=usable*(panels.length===0?1:panels.length===1?.68:panels.length===2?.56:.48);
 const gap=panels.length?16:0,each=panels.length?(usable-priceH-gap*(panels.length-1))/panels.length:0;
 const plotW=w-left-right,lo=Math.min(...data.map(x=>+x.low),...(opt.bb?bbLow.slice(start).filter(Number.isFinite):[])),hi=Math.max(...data.map(x=>+x.high),...(opt.bb?bbUp.slice(start).filter(Number.isFinite):[])),pad=(hi-lo)*.07||.5,min=lo-pad,max=hi+pad;
 const firstTime=chartParseDate(data[0]?.date)?.getTime()||0,lastTime=chartParseDate(data[data.length-1]?.date)?.getTime()||firstTime,span=Math.max(1,lastTime-firstTime);
 const x=i=>{const t=chartParseDate(data[Math.max(0,Math.min(data.length-1,i))]?.date)?.getTime();return left+((Number.isFinite(t)?t:firstTime)-firstTime)/span*plotW},py=v=>top+(max-v)/(max-min)*priceH;
 const candleW=Math.max(2,Math.min(11,plotW/Math.max(1,data.length)*.62));
 // Visually mark long gaps so a missing history section cannot look like
 // a real one-session price collapse.
 for(let i=1;i<data.length;i++){
  const prev=chartParseDate(data[i-1].date),curr=chartParseDate(data[i].date);
  const gapDays=prev&&curr?Math.round((curr-prev)/86400000):0;
  if(gapDays>14){
   const gx=(x(i-1)+x(i))/2;
   c.strokeStyle=C.muted;c.setLineDash([3,4]);c.beginPath();c.moveTo(gx,top);c.lineTo(gx,top+priceH);c.stroke();c.setLineDash([]);
   c.fillStyle=C.muted;c.textAlign='center';c.font='9px system-ui';c.fillText('DATA GAP '+gapDays+'d',gx,top+13);
  }
 }
 c.font='10px system-ui';c.lineWidth=1;
 for(let k=0;k<=4;k++){const val=max-(max-min)*k/4,yy=top+priceH*k/4;c.strokeStyle=C.grid;c.beginPath();c.moveTo(left,yy);c.lineTo(w-right,yy);c.stroke();c.fillStyle=C.muted;c.textAlign='right';c.fillText(fmt(val,2),left-6,yy+3)}
 const drawLine=(arr,color,width=1.4,dash=[])=>{c.beginPath();let begun=false,prevDate=null;arr.slice(start,end).forEach((v,i)=>{const currentDate=chartParseDate(data[i]?.date);if(prevDate&&currentDate&&(currentDate-prevDate)>14*86400000)begun=false;prevDate=currentDate;if(v==null||!Number.isFinite(v)){begun=false;return}if(!begun){c.moveTo(x(i),py(v));begun=true}else c.lineTo(x(i),py(v))});c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([])};
 data.forEach((z,i)=>{const xx=x(i),up=+z.close>=+z.open,col=up?C.up:C.down;c.strokeStyle=col;c.fillStyle=col;c.beginPath();c.moveTo(xx,py(+z.high));c.lineTo(xx,py(+z.low));c.stroke();const yo=py(Math.max(+z.open,+z.close)),yc=py(Math.min(+z.open,+z.close));c.fillRect(xx-candleW/2,yo,candleW,Math.max(1.5,yc-yo))});
 if(opt.bb){drawLine(bbUp,C.bb,1,[4,3]);drawLine(bbMid,C.bb,1);drawLine(bbLow,C.bb,1,[4,3])}
 if(opt.ma10)drawLine(ma10,C.ma10,1.5);if(opt.ma20)drawLine(ma20,C.ma20,1.5);if(opt.ma50)drawLine(ma50,C.ma50,1.7);if(opt.ma200)drawLine(ma200,'#e0a2d7',2);
 if(opt.levels&&data.length){const rh=Math.max(...data.slice(-20).map(z=>+z.high)),rl=Math.min(...data.slice(-20).map(z=>+z.low));[rh,rl].forEach((v,i)=>{const yy=py(v);c.strokeStyle=i?'#20bd8b':'#f2c14e';c.setLineDash([5,4]);c.beginPath();c.moveTo(left,yy);c.lineTo(w-right,yy);c.stroke();c.setLineDash([]);c.fillStyle=i?'#20bd8b':'#f2c14e';c.textAlign='right';c.fillText((i?'Hỗ trợ ':'Kháng cự ')+fmt(v,2),w-right-3,yy-4)})}
 if(opt.wyckoff&&data.length>20){for(let i=Math.max(20,start);i<all.length;i++){const marker=wyckoffMarker(all[i],all.slice(i-20,i));if(marker){const idx=i-start;if(idx>=0&&idx<data.length){const xx=x(idx),isLow=marker.code==='SP'||marker.code==='SOS',yy=isLow?py(+all[i].low)+13:py(+all[i].high)-8;c.fillStyle=marker.color;c.beginPath();c.arc(xx,yy-3,9,0,Math.PI*2);c.fill();c.fillStyle='#fff';c.font='bold 8px system-ui';c.textAlign='center';c.fillText(marker.code,xx,yy)}}}}
 c.fillStyle=C.muted;c.textAlign='left';c.font='10px system-ui';c.fillText('GIÁ · MA / BOLLINGER / WYCKOFF (tùy chọn)',left,12);
 let panelY=top+priceH+gap;
 panels.forEach(key=>{const ph=each,base=panelY;c.strokeStyle=C.grid;c.beginPath();c.moveTo(left,base+ph);c.lineTo(w-right,base+ph);c.stroke();
  if(key==='volume'){const maxVol=Math.max(1,...data.map(z=>+z.volume||0));data.forEach((z,i)=>{const bh=(+z.volume||0)/maxVol*(ph-12);c.fillStyle=+z.close>=+z.open?C.up:C.down;c.globalAlpha=.75;c.fillRect(x(i)-candleW/2,base+ph-bh,candleW,Math.max(1,bh));c.globalAlpha=1});c.fillStyle=C.muted;c.textAlign='left';c.fillText('KHỐI LƯỢNG',left,base+9)}
  if(key==='rsi'){[30,50,70].forEach(v=>{const yy=base+(100-v)/100*ph;c.strokeStyle=C.grid;c.setLineDash(v===50?[]:[3,4]);c.beginPath();c.moveTo(left,yy);c.lineTo(w-right,yy);c.stroke();c.setLineDash([]);c.fillStyle=C.muted;c.textAlign='right';c.fillText(String(v),left-6,yy+3)});c.beginPath();let begun=false,prevDate=null;rsi.slice(start,end).forEach((v,i)=>{const currentDate=chartParseDate(data[i]?.date);if(prevDate&&currentDate&&(currentDate-prevDate)>14*86400000)begun=false;prevDate=currentDate;if(v==null||!Number.isFinite(v)){begun=false;return}const xx=x(i),yy=base+(100-v)/100*ph;if(!begun){c.moveTo(xx,yy);begun=true}else c.lineTo(xx,yy)});c.strokeStyle=C.rsi;c.lineWidth=1.8;c.stroke();c.fillStyle=C.muted;c.textAlign='left';c.fillText('RSI(14)',left,base+9)}
  if(key==='macd'){const vals=macd.slice(start,end),sig=signal.slice(start,end),hs=hist.slice(start,end),abs=Math.max(.01,...vals.map(Math.abs),...sig.map(Math.abs),...hs.map(Math.abs)),mid=base+ph/2,scale=(ph*.42)/abs;c.strokeStyle=C.grid;c.beginPath();c.moveTo(left,mid);c.lineTo(w-right,mid);c.stroke();hs.forEach((v,i)=>{c.fillStyle=v>=0?C.up:C.down;c.globalAlpha=.65;c.fillRect(x(i)-candleW/2,mid-v*scale,candleW,Math.max(1,Math.abs(v*scale)));c.globalAlpha=1});[[vals,C.ma20],[sig,C.ma10]].forEach(([arr,col])=>{c.beginPath();let begun=false,prevDate=null;arr.forEach((v,i)=>{const currentDate=chartParseDate(data[i]?.date);if(prevDate&&currentDate&&(currentDate-prevDate)>14*86400000)begun=false;prevDate=currentDate;if(v==null||!Number.isFinite(v)){begun=false;return}if(!begun){c.moveTo(x(i),mid-v*scale);begun=true}else c.lineTo(x(i),mid-v*scale)});c.strokeStyle=col;c.lineWidth=1.5;c.stroke()});c.fillStyle=C.muted;c.textAlign='left';c.fillText('MACD(12,26,9)',left,base+9)}
  panelY+=ph+gap;
 });
 c.textAlign='center';c.fillStyle=C.muted;const ticks=Math.min(5,data.length);for(let k=0;k<ticks;k++){const i=ticks===1?0:Math.round(k*(data.length-1)/(ticks-1));c.fillText(chartDateLabel(data[i].date),x(i),h-5)}
 const last=data[data.length-1];c.textAlign='right';c.fillStyle=+last.close>=+last.open?C.up:C.down;c.font='bold 11px system-ui';c.fillText(fmt(+last.close,2),w-right,12);
}

function inspectChartCandle(canvas,all,event){
 all=chartVisibleSeries(chartSeries(all));
 const panel=$('chartCandleInfo');if(!panel||!canvas||!all.length)return;panel.hidden=false;
 const count=Math.max(chartInterval==='M'?1:chartInterval==='W'?2:10,Math.min(all.length,chartView.count||chartDefaultCount(all.length))),end=Math.max(count,all.length-(chartView.endOffset||0)),start=Math.max(0,end-count),data=all.slice(start,end),rect=canvas.getBoundingClientRect();
 const px=(event.clientX-rect.left)*(canvas.clientWidth/rect.width),left=49,right=48,plotW=canvas.clientWidth-left-right;
 const index=Math.max(0,Math.min(data.length-1,Math.floor((px-left)/plotW*data.length)));
 const z=data[index],globalIndex=start+index,closes=all.map(x=>+x.close);
 const ma=(p)=>globalIndex+1<p?null:closes.slice(globalIndex-p+1,globalIndex+1).reduce((a,b)=>a+b,0)/p;
 const r=globalIndex>=14?chartRSI(closes)[globalIndex]:null;
 const ema12=chartEMA(closes,12),ema26=chartEMA(closes,26),macd=closes.map((_,i)=>ema12[i]-ema26[i]),signal=chartEMA(macd,9);
 const bb=globalIndex>=19?(()=>{const v=closes.slice(globalIndex-19,globalIndex+1),m=v.reduce((a,b)=>a+b,0)/20,sd=Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/20);return {lo:m-2*sd,mid:m,hi:m+2*sd}})():null;
 const marker=globalIndex>=20?wyckoffMarker(z,all.slice(globalIndex-20,globalIndex)):null;let tag=marker?'Ứng viên '+marker.name:'Không có tín hiệu Spring / SOS / Upthrust / SOW theo bộ lọc hiện tại'
 const date=String(z.date||'').slice(0,10),change=+z.close-(+z.open);
 panel.innerHTML=`<button type="button" class="chart-candle-close" aria-label="Đóng chi tiết nến">×</button><div class="between"><b>${date||'Phiên được chọn'}</b><span class="${change>=0?'green':'red'}">${change>=0?'Tăng':'Giảm'} ${fmt(Math.abs(change),2)}</span></div>
 <div class="indicator" style="margin-top:8px">
 <div><span class="muted tiny">Mở cửa</span><b>${fmtPrice(+z.open)}</b></div><div><span class="muted tiny">Cao nhất</span><b>${fmtPrice(+z.high)}</b></div><div><span class="muted tiny">Thấp nhất</span><b>${fmtPrice(+z.low)}</b></div>
 <div><span class="muted tiny">Đóng cửa</span><b>${fmtPrice(+z.close)}</b></div><div><span class="muted tiny">Khối lượng</span><b>${fmt(+z.volume||0)}</b></div><div><span class="muted tiny">Wyckoff</span><b>${tag}</b></div></div>
 <div class="row tiny" style="margin-top:9px"><span>MA10: <b>${fmtPrice(ma(10))}</b></span><span>MA20: <b>${fmtPrice(ma(20))}</b></span><span>MA50: <b>${fmtPrice(ma(50))}</b></span></div>
 <div class="row tiny" style="margin-top:5px"><span>RSI14: <b>${r==null?'—':fmt(r,1)}</b></span><span>MACD: <b>${fmt(macd[globalIndex],3)}</b></span><span>Signal: <b>${fmt(signal[globalIndex],3)}</b></span></div>
 ${bb?`<div class="muted tiny" style="margin-top:5px">Bollinger: ${fmtPrice(bb.lo)} – ${fmtPrice(bb.hi)} (giữa ${fmtPrice(bb.mid)})</div>`:''}
 <div class="muted tiny" style="margin-top:7px">Phiên ${index+1}/${data.length} trong vùng biểu đồ đang xem. Các dấu Wyckoff là ứng viên tự động, không phải tín hiệu mua/bán đã xác nhận.</div>`;
}
function drawLine(canvas,a){if(!canvas)return;let w=canvas.clientWidth||320,h=canvas.clientHeight||210,dpr=window.devicePixelRatio||1;canvas.width=w*dpr;canvas.height=h*dpr;let c=canvas.getContext('2d');c.scale(dpr,dpr);c.clearRect(0,0,w,h);c.strokeStyle='#263951';c.lineWidth=1;for(let i=1;i<4;i++){c.beginPath();c.moveTo(0,h*i/4);c.lineTo(w,h*i/4);c.stroke()}if(!a.length){c.fillStyle='#95a6bd';c.font='12px system-ui';c.fillText('Chưa có dữ liệu — nhập phiên hoặc tải CSV',10,h/2);return}let dat=a.slice(-45),lo=Math.min(...dat.map(x=>x.low)),hi=Math.max(...dat.map(x=>x.high));if(lo===hi)hi=lo+1;let pad=12,xx=i=>pad+i*(w-2*pad)/Math.max(1,dat.length-1),yy=v=>h-pad-(v-lo)/(hi-lo)*(h-2*pad);c.strokeStyle='#6ea8fe';c.lineWidth=2;c.beginPath();dat.forEach((x,i)=>{if(i===0)c.moveTo(xx(i),yy(x.close));else c.lineTo(xx(i),yy(x.close))});c.stroke();dat.forEach((x,i)=>{c.strokeStyle=x.close>=x.open?'#29c58a':'#ff667a';c.beginPath();c.moveTo(xx(i),yy(x.high));c.lineTo(xx(i),yy(x.low));c.stroke();c.fillStyle=x.close>=x.open?'#29c58a':'#ff667a';c.fillRect(xx(i)-2,yy(Math.max(x.open,x.close)),4,Math.max(2,Math.abs(yy(x.open)-yy(x.close))))});c.fillStyle='#95a6bd';c.font='11px system-ui';c.fillText(fmt(hi,2),4,12);c.fillText(fmt(lo,2),4,h-3)}
function positionSignal(m,sym){
 const d=decisionAssessment(m,sym),a=String(d.action||'').toUpperCase();
 if(a.includes('CHỐT DẦN'))return {label:'CHỐT DẦN',tone:'warn',detail:d.reason||d.plan||''};
 if(a.includes('THOÁT VỊ THẾ')||a.includes('THOÁT TOÀN BỘ'))return {label:'THOÁT VỊ THẾ',tone:'bad',detail:d.reason||d.plan||''};
 if(a.includes('CẢNH BÁO'))return {label:'CẢNH BÁO',tone:'warn',detail:d.reason||d.plan||''};
 if(a.includes('BÁN')||a.includes('HẠ TỶ TRỌNG')||a.includes('GIẢM TỶ TRỌNG'))return {label:'BÁN GIẢM',tone:'bad',detail:d.reason||d.plan||''};
 if(a.includes('MUA'))return {label:'MUA',tone:'good',detail:d.reason||d.plan||''};
 return {label:'GIỮ / THEO DÕI',tone:'neutral',detail:d.reason||d.plan||'Chưa có tín hiệu hành động rõ ràng.'};
}
function riskLevels(m,sym,p){
 const a=m?.a||[],rawRows=rawCandles(sym),daily=rawRows.filter(z=>!z.is_intraday),lastDaily=daily[daily.length-1],raw=m?.rawLast,mode=p?.alertMode||state.settings.alertPriceMode||'close',live=mode==='intraday'&&raw?.is_intraday,price=live?+raw.close:+(lastDaily?.close??raw?.close),x=m?.last;
 if(!x||!Number.isFinite(price)||price<=0||a.length<20)return {ready:false,price,mode};
 const factor=lastDaily&&x.close>0?(+lastDaily.close)/(+x.close):1;
 const rows=a.slice(-21),tr=[];for(let i=Math.max(1,a.length-20);i<a.length;i++){const c=a[i],pr=a[i-1];tr.push(Math.max(c.high-c.low,Math.abs(c.high-pr.close),Math.abs(c.low-pr.close)))}const atr=tr.length?tr.reduce((s,v)=>s+v,0)/tr.length:null;
 const lows=a.slice(-20,-1).map(z=>+z.low*factor).filter(v=>v>0&&v<price),lows60=a.slice(-60,-1).map(z=>+z.low*factor).filter(v=>v>0&&v<price);
 const supports=[m.ma20?m.ma20*factor:null,m.ma50?m.ma50*factor:null,lows.length?Math.min(...lows):null,lows60.length?Math.min(...lows60):null].filter(v=>Number.isFinite(v)&&v>0&&v<price);
 const support=supports.length?Math.max(...supports):null,volBuffer=Math.max((atr||price*.025)*1.25,price*.015);
 let stop=Number.isFinite(+p.stop)&&+p.stop>0?+p.stop:(support?support-volBuffer:(+p.cost||price)-Math.max((atr||price*.025)*2.2,price*.06));
 if(stop>=price)stop=price-Math.max((atr||price*.025)*1.5,price*.04);
 const entry=+p.cost>0?+p.cost:price,risk=Math.max(entry-stop,(atr||entry*.025)*1.5,entry*.03),autoT1=entry+2*risk,autoT2=entry+3*risk;
 const target1=Number.isFinite(+p.target1)&&+p.target1>entry?+p.target1:autoT1,target2=Number.isFinite(+p.target2)&&+p.target2>target1?+p.target2:Math.max(autoT2,target1+risk);
 const highs=a.slice(-20).map(z=>+z.high*factor).filter(v=>v>0),peak=highs.length?Math.max(...highs):price;
 const autoTrail=price>entry?Math.max(stop,Math.min(price*.985,peak-Math.max((atr||price*.025)*2,price*.04))):stop;
 const trailingStop=Number.isFinite(+p.trailingStop)&&+p.trailingStop>0?Math.max(stop,+p.trailingStop):autoTrail;
 const hitStop=price<=stop,hitTrail=price<=trailingStop&&price>stop,hitT1=price>=target1,hitT2=price>=target2;
 const near=(v,side)=>side==='below'?price>v&&price<=v*1.03:price<v&&price>=v*.97;
 const nearStop=!hitStop&&near(stop,'below'),nearTrail=!hitTrail&&!hitStop&&price>trailingStop&&price<=trailingStop*1.03,nearT1=!hitT1&&near(target1,'above'),nearT2=!hitT2&&near(target2,'above');
 const status=hitStop?'ĐÃ CHẠM CẮT LỖ':hitTrail?'ĐÃ CHẠM TRAILING STOP':hitT2?'ĐÃ CHẠM CHỐT LỜI 2':hitT1?'ĐÃ CHẠM CHỐT LỜI 1':nearStop?'GẦN CẮT LỖ':nearTrail?'GẦN TRAILING STOP':nearT2?'GẦN CHỐT LỜI 2':nearT1?'GẦN CHỐT LỜI 1':'CHƯA GẦN NGƯỠNG';
 const tone=hitStop||hitTrail?'bad':hitT1||hitT2?'good':nearStop||nearTrail||nearT1||nearT2?'warn':'neutral';
 const rs=relativeStrengthMetrics(sym),wy=analyze(sym),why=[support?'Hỗ trợ/MA gần nhất '+fmtPrice(support):'chưa xác định hỗ trợ rõ',atr?'ATR20 xấp xỉ '+fmtPrice(atr):'ATR chưa đủ','Momentum 20/60 phiên '+[rs.m20,rs.m60].map(v=>v?pct(v.stockReturn):'—').join(' / '),'RS tương đối 20/60 phiên '+[rs.m20,rs.m60].map(v=>v?pct(v.relative):'—').join(' / '),wy.label||'Wyckoff/VSA cần xác nhận'];
 return {ready:true,price,stop,target1,target2,trailingStop,status,tone,mode,hitStop,hitTrail,hitT1,hitT2,nearStop,nearTrail,nearT1,nearT2,source:(p.stop||p.target1||p.target2||p.trailingStop)?'Có mức do người dùng chỉnh':'Tự tính theo hỗ trợ, MA20/50, ATR và R:R 2R/3R',why:why.join(' · ')};
}
function riskSummaryHTML(m,sym,p){
 if(!p||!m)return '';const r=riskLevels(m,sym,p);if(!r.ready)return '<br><small class="muted">Quản trị rủi ro: cần tối thiểu 20 phiên dữ liệu.</small>';
 const status='<span class="position-signal '+r.tone+'">'+r.status+'</span>',basis=r.mode==='intraday'?'Giá trong phiên':'Giá đóng cửa',qty1=Math.round((+p.qty||0)*.3),qty2=Math.round((+p.qty||0)*.3);
 return '<br><small class="muted"><b>'+status+'</b><br>'+basis+' '+fmtPrice(r.price)+'<br>Cắt lỗ '+fmtPrice(r.stop)+' · TP1 '+fmtPrice(r.target1)+' (bán ~30%: '+fmt(qty1)+') · TP2 '+fmtPrice(r.target2)+' (bán ~30%: '+fmt(qty2)+')<br>Trailing stop '+fmtPrice(r.trailingStop)+'<br>'+r.source+'<br>'+r.why+'</small>';
}
function renderPortfolio(){const page=$('portfolio');if(!page||page.hidden||!page.classList.contains('active'))return;let body=$('portfolioRows');body.innerHTML='';Object.entries(state.positions).forEach(([sym,p])=>{let m=metrics(sym),x=m.rawLast,signal=positionSignal(m,sym),price=x?.close||0,val=price*p.qty*1000,pnl=(price-p.cost)*p.qty*1000,pr=p.cost?pnl/(p.cost*p.qty)*100:0;let tr=document.createElement('tr');tr.innerHTML=`<td><b>${sym}</b><br><small class="muted">${p.note||''}</small></td><td>${fmt(p.qty)}</td><td>${fmtPrice(p.cost)}</td><td>${x?fmtPrice(price):'—'}</td><td>${x?fmt(val)+' đ':'—'}</td><td class="${pnl>=0?'green':'red'}">${x?fmt(pnl)+' đ':'—'}</td><td class="${pr>=0?'green':'red'}">${x?pct(pr):'—'}</td><td><span class="position-signal ${signal.tone}" title="${signal.detail.replace(/"/g,'&quot;')}">${signal.label}</span>${riskSummaryHTML(m,sym,p)}</td><td><div class="row"><button class="ghost" data-edit="${sym}">Sửa</button><button class="danger" data-delete-position="${sym}">Xóa</button></div></td>`;body.append(tr)});body.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{let p=state.positions[b.dataset.edit];$('pSymbol').value=b.dataset.edit;$('pQty').value=p.qty;$('pCost').value=p.cost;$('pNote').value=p.note||'';$('pStop').value=p.stop||'';$('pTarget1').value=p.target1||'';$('pTarget2').value=p.target2||'';$('pTrailingStop').value=p.trailingStop||'';$('pAlertMode').value=p.alertMode||state.settings.alertPriceMode||'close';toast('Đã nạp vị thế để chỉnh sửa.')});body.querySelectorAll('[data-delete-position]').forEach(b=>b.onclick=async()=>{let sym=b.dataset.deletePosition;if(!confirm('Xóa vị thế '+sym+' khỏi danh mục? Mã vẫn nằm trong danh sách theo dõi.'))return;const previous=state.positions[sym];delete state.positions[sym];save();log('Yêu cầu xóa vị thế '+sym+' khỏi danh mục; giữ nguyên watchlist.');render();const ok=await syncPrivatePortfolio();if(ok){log('Đã xóa vị thế '+sym+' khỏi kho GitHub riêng tư.');toast('Đã xóa '+sym+' và đồng bộ GitHub.')}else{state.positions[sym]=previous;save();render();toast('GitHub chưa xác nhận xóa '+sym+'. Đã khôi phục vị thế trên app để tránh lệch dữ liệu.')}})}
function renderAlerts(){let lists=[$('alertList'),$('settingsAlerts')];lists.forEach(el=>el.innerHTML='');state.alerts.forEach(a=>{let m=metrics(a.symbol),x=m.rawLast,mode=a.alertMode||state.settings.alertPriceMode||'close',live=mode==='intraday'&&x?.is_intraday,price=live?+x.close:+(rawCandles(a.symbol).filter(z=>!z.is_intraday).slice(-1)[0]?.close??x?.close),hit=a.active&&Number.isFinite(price)&&(a.type==='above'?price>=a.price:price<=a.price),near=a.active&&!hit&&Number.isFinite(price)&&(a.type==='above'?price<a.price&&price>=a.price*.97:price>a.price&&price<=a.price*1.03),text=`${a.symbol} ${a.type==='above'?'≥':'≤'} ${fmtPrice(a.price)} · ${a.note||'Không có ghi chú'}`;lists.forEach(el=>{let d=document.createElement('div');d.className='stock';d.innerHTML=`<div><b>${text}</b><small>${Number.isFinite(price)?(live?'Giá trong phiên: ':'Giá đóng cửa: ')+fmtPrice(price):'Chưa có giá'} · ${a.active?'Đang bật':'Đã tắt'}</small>${hit?'<span class="tag warn">ĐÃ CHẠM NGƯỠNG</span>':near?'<span class="tag warn">GẦN NGƯỠNG (3%)</span>':''}</div><div class="row"><button class="ghost" data-toggle="${a.id}">${a.active?'Tắt':'Bật'}</button><button class="danger" data-del="${a.id}">Xóa</button></div>`;el.append(d)})});document.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=()=>{let a=state.alerts.find(a=>a.id==b.dataset.toggle);a.active=!a.active;save();renderAlerts()});document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{state.alerts=state.alerts.filter(a=>a.id!=b.dataset.del);save();renderAlerts()});if(!state.alerts.length)lists.forEach(el=>el.innerHTML='<div class="muted tiny">Chưa tạo cảnh báo nào.</div>')}
function renderLogs(){if(!$('dataLog'))return;$('dataLog').innerHTML=state.logs.slice(0,25).map(x=>`<div class="stock"><div><b>${x.text}</b><small>${x.date}</small></div></div>`).join('')||'<p class="muted">Chưa có nhật ký.</p>'}
function toast(s){let t=$('toast');t.textContent=s;t.style.display='block';clearTimeout(window._toastTimer);window._toastTimer=setTimeout(()=>t.style.display='none',3500)}function navigate(page){document.querySelectorAll('main.wrap > section.page').forEach(p=>{const active=p.id===page;p.hidden=!active;p.classList.toggle('active',active)});$('chartCandleInfo')?.addEventListener('click',e=>{if(e.target.closest('.chart-candle-close'))$('chartCandleInfo').hidden=true});document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));if(page==='analysis')renderAnalysis();if(page==='portfolio')renderPortfolio();if(page==='validation')renderValidation();window.scrollTo({top:0,behavior:'smooth'})}
const chartCanvas=$('priceChart');if(chartCanvas){
 chartCanvas.style.touchAction='none';
 chartCanvas.addEventListener('pointerdown',e=>{chartCanvas.setPointerCapture?.(e.pointerId);chartPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(chartPointers.size===1)chartDrag={x:e.clientX,start:chartView.endOffset||0};else if(chartPointers.size===2){const p=[...chartPointers.values()];chartPinch={distance:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),count:chartView.count||chartDefaultCount(chartVisibleSeries(chartSeries(metrics(activeSymbol())?.a||[])).length)};}});
 chartCanvas.addEventListener('pointermove',e=>{if(!chartPointers.has(e.pointerId))return;chartPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const all=chartVisibleSeries(chartSeries(metrics(activeSymbol())?.a||[]));if(chartPointers.size===1&&chartDrag){const dx=e.clientX-chartDrag.x,step=Math.max(1,Math.round(Math.abs(dx)/Math.max(1,chartCanvas.clientWidth-97)*(chartView.count||66)));if(Math.abs(dx)>3){chartView.endOffset=Math.max(0,Math.min(Math.max(0,all.length-10),chartDrag.start+(dx>0?step:-step)));drawProfessionalChart(chartCanvas,all);inspectChartCandle(chartCanvas,all,e);}}else if(chartPointers.size===2&&chartPinch){const p=[...chartPointers.values()],dist=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),factor=chartPinch.distance/Math.max(1,dist);chartView.count=Math.max(10,Math.min(all.length,Math.round(chartPinch.count*factor)));drawProfessionalChart(chartCanvas,all);}});
 const end=e=>{const tap=chartPointers.get(e.pointerId);if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<9&&chartPointers.size===1)inspectChartCandle(chartCanvas,metrics(activeSymbol())?.a||[],e);chartPointers.delete(e.pointerId);if(chartPointers.size===0){chartDrag=null;chartPinch=null;}else if(chartPointers.size===1){const p=[...chartPointers.values()][0];chartDrag={x:p.x,start:chartView.endOffset||0};chartPinch=null;}};
 chartCanvas.addEventListener('pointerup',end);chartCanvas.addEventListener('pointercancel',end);
 chartCanvas.addEventListener('wheel',e=>{e.preventDefault();const all=chartVisibleSeries(chartSeries(metrics(activeSymbol())?.a||[])),base=chartView.count||chartDefaultCount(all.length);chartView.count=Math.max(10,Math.min(all.length,Math.round(base*(e.deltaY>0?1.15:.87))));drawProfessionalChart(chartCanvas,all);},{passive:false});
}
$('chartZoomIn')?.addEventListener('click',()=>{const all=chartVisibleSeries(chartSeries(metrics(activeSymbol())?.a||[]));chartView.count=Math.max(chartInterval==='M'?1:chartInterval==='W'?2:10,Math.round((chartView.count||all.length*.25)*.75));drawProfessionalChart($('priceChart'),all)});
$('chartZoomOut')?.addEventListener('click',()=>{const all=chartVisibleSeries(chartSeries(metrics(activeSymbol())?.a||[]));chartView.count=Math.min(all.length,Math.round((chartView.count||all.length*.25)*1.35));drawProfessionalChart($('priceChart'),all)});
$('chartInterval')?.addEventListener('change',e=>{
 chartInterval=e.target.value;chartView={count:null,endOffset:0};
 drawProfessionalChart($('priceChart'),metrics(activeSymbol())?.a||[]);
 let msg='Nến ngày sử dụng dữ liệu OHLCV gốc.';
 if(chartInterval==='W')msg='Nến tuần tổng hợp từ dữ liệu ngày: mở cửa phiên đầu tuần, cao/thấp nhất tuần, đóng cửa phiên cuối tuần và tổng khối lượng.';
 if(chartInterval==='M')msg='Nến tháng tổng hợp từ dữ liệu ngày.';
 $('chartCandleInfo').innerHTML='<span class="muted tiny">'+msg+'</span>';
});
document.querySelectorAll('[data-chart-range]').forEach(b=>b.addEventListener('click',()=>{chartRange=b.dataset.chartRange;chartView={count:null,endOffset:0};document.querySelectorAll('[data-chart-range]').forEach(x=>x.classList.toggle('active',x===b));const m=metrics(activeSymbol());drawProfessionalChart($('priceChart'),m?.a||[])}));document.querySelectorAll('[data-chart-toggle]').forEach(el=>{const opts={ma10:true,ma20:true,ma50:true,bb:false,volume:true,rsi:true,macd:false,wyckoff:true,levels:false,...chartOptions()};el.checked=!!opts[el.dataset.chartToggle];el.addEventListener('change',()=>{opts[el.dataset.chartToggle]=el.checked;localStorage.setItem('vsl_chart_options',JSON.stringify(opts));const canvas=$('priceChart');canvas.style.height=(560+(['volume','rsi','macd'].filter(k=>opts[k]).length-2)*65)+'px';drawProfessionalChart(canvas,metrics(activeSymbol())?.a||[])})});document.querySelectorAll('main.wrap > section.page').forEach(p=>{p.hidden=!p.classList.contains('active')});document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.page)));$('refreshBtn').onclick=async()=>{await syncMarketData(true);render();toast('Đã kiểm tra dữ liệu tự động và tính lại chỉ báo.')};$('analysisSymbol').onchange=()=>{state.selectedSymbol=$('analysisSymbol').value;save();renderAnalysis();renderDashboard()};
$('validationAdd').onclick=async()=>{const sym=String($('validationSymbol').value||'').trim().toUpperCase().replace(/[^A-Z0-9.]/g,'');if(!/^[A-Z0-9.]{2,12}$/.test(sym))return toast('Mã cổ phiếu chưa hợp lệ.');if((state.validationSymbols||[]).includes(sym))return toast(sym+' đã có trong danh sách kiểm chứng.');state.validationSymbols.push(sym);state.validationExchanges=state.validationExchanges||{};state.validationExchanges[sym]=$('validationExchange').value;save();$('validationSymbol').value='';renderValidation();toast('Đã thêm '+sym+'. Đang yêu cầu đưa mã vào nguồn dữ liệu tự động…');await openWatchlistRequest('add',sym,state.validationExchanges[sym]);};
$('validationCapture').onclick=()=>{const r=captureValidationSnapshot();renderValidation();toast(r.saved?'Đã bổ sung '+r.saved+' mã theo ngày giao dịch thực tế; bỏ qua '+(r.skipped||0)+' mã đã có.':r.exists?'Không có bản ghi mới: các mã đã lưu cho ngày giao dịch này được giữ nguyên.':'Chưa có dữ liệu OHLCV hợp lệ để lưu.')};
$('validationExport').onclick=()=>{
 const rows=state.validationSnapshots||[];if(!rows.length)return toast('Chưa có nhật ký để xuất.');
 const cols=['captureDate','symbol','marketDate','price','volume','momentum20','momentum60','momentum120','relative20','relative60','relative120','wyckoff','action','reason','plan','stop','target1','target2','trailingStop','return1','excessVni1','return3','excessVni3','return5','excessVni5','firstTouch5','return10','excessVni10','return20','excessVni20'];
 const esc=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const csv=[cols.join(','),...rows.map(r=>{
  const o1=validationOutcomes(r,1),o3=validationOutcomes(r,3),o5=validationOutcomes(r,5),o10=validationOutcomes(r,10),o20=validationOutcomes(r,20);
  return [r.date,r.symbol,r.dataDate,r.price,r.volume,r.kpi?.momentum20,r.kpi?.momentum60,r.kpi?.momentum120,r.kpi?.relative20,r.kpi?.relative60,r.kpi?.relative120,(r.analysis?.signals||[]).join(' | '),r.recommendation?.action,r.recommendation?.reason,r.recommendation?.plan,r.risk?.stop,r.risk?.target1,r.risk?.target2,r.risk?.trailingStop,o1?.ret,o1?.excessReturn,o3?.ret,o3?.excessReturn,o5?.ret,o5?.excessReturn,o5?.firstTouch,o10?.ret,o10?.excessReturn,o20?.ret,o20?.excessReturn].map(esc).join(',');
 })].join('\n');
 const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='vietstocklab-validation-'+localTradingDate()+'.csv';a.click();URL.revokeObjectURL(url);
};
maybeAutoCaptureValidation();setInterval(maybeAutoCaptureValidation,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)maybeAutoCaptureValidation()});
async function openWatchlistRequest(action,sym,exchange='HOSE'){
 const stocks=[...new Set([...state.stocks.map(s=>s.symbol),...(state.validationSymbols||[])])];
 const exchanges=Object.fromEntries([...state.stocks.map(s=>[s.symbol,s.exchange]),...(state.validationSymbols||[]).map(sym=>[sym,state.validationExchanges?.[sym]||'HOSE'])].map(([sym,ex])=>[sym,['HOSE','HNX','UPCOM'].includes(ex)?ex:'HOSE']));
 try{
  toast('Đang gửi danh sách theo dõi lên GitHub…');
  const queued=await fetch(PORTFOLIO_WORKER,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'watchlist',stocks,exchanges})}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.detail||d.error||'Worker từ chối yêu cầu');return d});
  if(queued.status!=='queued'||!queued.request_id)throw new Error('GitHub chưa nhận yêu cầu danh sách theo dõi');
  log('Đã gửi danh sách theo dõi ('+stocks.length+' mã) lên GitHub; đang chờ xác nhận.');
  let last='';
  for(let i=0;i<60;i++){
   await waitForSync(2000);
   try{
    const r=await fetch(PORTFOLIO_WORKER,{cache:'no-store'}),d=await r.json();
    if(!r.ok)throw new Error(d.detail||d.error||'Không đọc được kho riêng tư');
    const remote=d.watchlist;
    const currentStocks=state.stocks.map(s=>s.symbol);
    const currentExchanges=Object.fromEntries(state.stocks.map(s=>[s.symbol,['HOSE','HNX','UPCOM'].includes(s.exchange)?s.exchange:'HOSE']));
    const sameList=remote&&JSON.stringify(remote.stocks)===JSON.stringify(currentStocks);
    const sameExchanges=remote&&JSON.stringify(Object.fromEntries(Object.entries(remote.exchanges||{}).sort()))===JSON.stringify(Object.fromEntries(Object.entries(currentExchanges).sort()));
    // Concurrent add/remove actions may be coalesced by Actions into the newest
    // snapshot. Confirm the actual current list as well as the request id.
    if(remote&&(remote.last_request_id===queued.request_id||(sameList&&sameExchanges))){
     const confirmedStocks=remote.stocks||currentStocks;
     const msg='GitHub đã xác nhận danh sách theo dõi ('+confirmedStocks.length+' mã): '+confirmedStocks.join(', ')+'. Danh sách này đã được lưu; CafeF sẽ sử dụng ở lần cập nhật dữ liệu kế tiếp.';
     log(msg);toast('Đã đồng bộ danh sách theo dõi lên GitHub.');return true;
    }
   }catch(err){last=err.message}
  }
  throw new Error('Chưa nhận được xác nhận watchlist.json sau 120 giây. Yêu cầu có thể vẫn đang được xử lý; danh sách trên điện thoại vẫn được giữ. '+last);
 }catch(err){
  const msg='Đồng bộ danh sách theo dõi chưa được xác nhận: '+err.message;
  log(msg);toast(msg);return false;
 }
}
function removeWatchlist(sym){if(!confirm('Bỏ '+sym+' khỏi danh sách theo dõi trên thiết bị này và yêu cầu đồng bộ lên GitHub?'))return;state.stocks=state.stocks.filter(s=>s.symbol!==sym);if(state.selectedSymbol===sym)state.selectedSymbol=state.stocks[0]?.symbol||'';save();log('Bỏ theo dõi '+sym+' trên thiết bị; đang yêu cầu đồng bộ GitHub.');render();openWatchlistRequest('REMOVE',sym)}
$('addStockBtn').onclick=()=>{let sym=prompt('Nhập mã cổ phiếu Việt Nam (ví dụ FPT):');if(!sym)return;sym=sym.trim().toUpperCase();if(!/^[A-Z0-9]{2,6}$/.test(sym))return toast('Mã không hợp lệ.');if(state.stocks.some(s=>s.symbol===sym))return toast('Mã đã có trong danh sách.');let name=prompt('Tên doanh nghiệp (có thể để trống):')||sym;let ex=(prompt('Sàn: HOSE, HNX hoặc UPCOM','HOSE')||'HOSE').toUpperCase();if(!['HOSE','HNX','UPCOM'].includes(ex))ex='HOSE';state.stocks.push({symbol:sym,name,exchange:ex});state.candles[sym]=[];state.selectedSymbol=sym;save();log('Thêm mã theo dõi '+sym+'; yêu cầu đồng bộ GitHub.');render();navigate('analysis');openWatchlistRequest('ADD',sym,ex)};
$('cDate').value=today();$('candleForm').onsubmit=e=>{e.preventDefault();let sym=$('candleSymbol').value,x={date:$('cDate').value,open:+$('cOpen').value,high:+$('cHigh').value,low:+$('cLow').value,close:+$('cClose').value,volume:+$('cVolume').value,source:$('cSource').value};if(x.high<Math.max(x.open,x.close,x.low)||x.low>Math.min(x.open,x.close,x.high)||x.volume<0)return toast('OHLC không hợp lệ, kiểm tra giá cao/thấp và khối lượng.');let arr=state.candles[sym]||(state.candles[sym]=[]);arr=arr.filter(c=>c.date!==x.date);arr.push(x);state.candles[sym]=arr.sort((a,b)=>a.date.localeCompare(b.date));state.selectedSymbol=sym;save();log(`Lưu ${sym} ngày ${x.date}, đóng cửa ${x.close}, KL ${x.volume.toLocaleString('vi-VN')}`);render();toast('Đã lưu phiên '+sym);navigate('analysis')};$('sampleBtn').onclick=()=>{state.candles.DHC=sampleDhc.map(x=>({...x}));state.selectedSymbol='DHC';save();log('Nạp lại 3 phiên DHC đã được người dùng cung cấp; chuỗi chưa đủ để tính MA10/MA50/RSI14.');render();toast('Đã nạp dữ liệu mẫu DHC.')};
$('positionForm').onsubmit=async e=>{e.preventDefault();let sym=$('pSymbol').value;state.positions[sym]={...(state.positions[sym]||{}),qty:+$('pQty').value,cost:+$('pCost').value,note:$('pNote').value.trim(),stop:+$('pStop').value||null,target1:+$('pTarget1').value||null,target2:+$('pTarget2').value||null,trailingStop:+$('pTrailingStop').value||null,alertMode:$('pAlertMode').value||'close'};save();log(`Cập nhật vị thế ${sym}: ${state.positions[sym].qty} cp, giá vốn ${state.positions[sym].cost}`);render();const ok=await syncPrivatePortfolio();toast(ok?'Đã lưu và đồng bộ '+sym+' lên GitHub.':'Đã lưu '+sym+' trên điện thoại, nhưng CHƯA đồng bộ GitHub. Kiểm tra trạng thái trong Cài đặt.')};$('riskCalc').onclick=()=>{let budget=+$('budget').value||0,risk=+$('riskPct').value||2,entry=+$('riskEntry').value,stop=+$('riskStop').value;state.settings.budget=budget;state.settings.riskPct=risk;save();if(!budget||!entry||!stop||entry<=stop)return $('riskResult').textContent='Cần nhập ngân sách, giá mua lớn hơn giá dừng lỗ.';let riskMoney=budget*risk/100,qty=Math.floor(riskMoney/((entry-stop)*1000)/100)*100,cap=Math.floor(budget/(entry*1000)/100)*100;qty=Math.min(qty,cap);$('riskResult').innerHTML=`Khối lượng tham khảo: <b>${fmt(qty)} cổ phiếu</b><br>Rủi ro dự kiến đến điểm dừng lỗ: ${fmt(qty*(entry-stop)*1000)} đ (${pct(qty*(entry-stop)*1000/budget*100)} ngân sách).<br><span class="muted tiny">Chưa tính phí, thuế, trượt giá và gap giảm.</span>`};
$('alertForm').onsubmit=e=>{e.preventDefault();let a={id:Date.now(),symbol:$('aSymbol').value,type:$('aType').value,price:+$('aPrice').value,note:$('aNote').value.trim(),active:true,alertMode:$('aAlertMode').value||'close'};state.alerts.push(a);save();log(`Tạo cảnh báo ${a.symbol} ${a.type} ${a.price}`);renderAlerts();$('aNote').value='';toast('Đã tạo cảnh báo.');};$('connectPrivate').onclick=connectPrivatePortfolio;$('syncPrivateNow').onclick=async()=>{const ok=await syncPrivatePortfolio();toast(ok?'Đã đồng bộ danh mục lên GitHub.':'Chưa đồng bộ được. Xem thông báo trong Cài đặt.');};if($('disconnectPrivate'))$('disconnectPrivate').onclick=disconnectPrivatePortfolio;privateStatus('Danh mục riêng tư được kết nối qua Cloudflare Worker. Không cần nhập token trên điện thoại.',true);renderSyncHistory();$('saveSettings').onclick=()=>{state.settings={...state.settings,riskPct:+$('riskPct').value||2,sensitivity:$('vsaSensitivity').value,investorName:$('investorName').value.trim(),budget:+$('budget').value||0,apiEndpoint:$('apiEndpoint').value.trim()};save();log('Lưu cài đặt ứng dụng');toast('Đã lưu cài đặt.')};$('installBtn').onclick=async()=>{if(deferredPrompt){deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null}else toast('Để cài PWA, cần triển khai app qua HTTPS rồi mở bằng Chrome Android.');};window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e});$('providerInfo').onclick=()=>window.open('https://www.vnstocks.com/docs/vnstock/thi-truong-market','_blank','noopener');$('fetchMarketBtn').onclick=()=>syncMarketData(true);$('runWorkflowInfo').onclick=()=>window.open('https://github.com/pttamdng/vietstock-lab/actions/workflows/refresh-market-data.yml','_blank','noopener');
$('downloadTemplate').onclick=()=>{let csv='symbol,date,open,high,low,close,volume\nDHC,2026-10-09,39.20,39.20,36.50,36.50,1611500\nDHC,2026-10-12,36.20,37.25,35.05,36.55,665800\nDHC,2026-10-13,36.95,37.40,35.90,36.80,957600\n';download('DHC-confirmed-sessions.csv',csv,'text/csv;charset=utf-8')};function download(name,data,type){let blob=new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}$('saveIntraday').onclick=()=>{
 const sym=($('intradaySymbol').value||'').trim().toUpperCase();
 const raw={price:$('intradayPrice').value,high:$('intradayHigh').value,low:$('intradayLow').value,volume:$('intradayVolume').value,open:$('intradayOpen').value};
 const price=Number(raw.price),high=Number(raw.high),low=Number(raw.low),volume=Number(raw.volume),open=raw.open===''?null:Number(raw.open);
 const status=$('intradayStatus');
 if(!sym||![raw.price,raw.high,raw.low,raw.volume].every(v=>v!==''&&Number.isFinite(Number(v)))||price<=0||high<=0||low<=0||high<Math.max(price,low)||low>Math.min(price,high)||volume<0||(open!==null&&(!Number.isFinite(open)||open<=0))){
  status.className='notice warn';status.textContent='Kiểm tra mã, giá hiện tại, giá cao/thấp và khối lượng. Các trường bắt buộc không được để trống; giá phải hợp lệ.';
  return;
 }
 if(!state.stocks.some(x=>x.symbol===sym)){state.stocks.push({symbol:sym,name:sym,exchange:$('intradayExchange').value||'HOSE'});if(!state.candles[sym])state.candles[sym]=[]}
 if(!state.intraday)state.intraday={};
 const date=localTradingDate(),entry=state.intraday[sym]&&state.intraday[sym].date===date?state.intraday[sym]:{date,snapshots:[]};
 entry.snapshots.push({time:new Date().toISOString(),price,high,low,volume,open});
 entry.snapshots=entry.snapshots.slice(-100);
 state.intraday[sym]=entry;save();log('Snapshot trong phiên '+sym+' lúc '+new Date().toLocaleTimeString('vi-VN')+'; giá '+price+', KL tích lũy '+volume+'.');
 if($('analysisSymbol')){const option=[...$('analysisSymbol').options].find(x=>x.value===sym);if(option)$('analysisSymbol').value=sym;state.selectedSymbol=sym}
 render();const updated=$('intradayStatus');updated.className='notice good';updated.textContent='Đã lưu Snapshot #'+entry.snapshots.length+' cho '+sym+'. Biểu đồ dùng nến tạm; dữ liệu cuối ngày vẫn được giữ riêng.';toast('Đã lưu dữ liệu trong phiên.');
};
$('importCsv').onclick=async()=>{let file=$('csvFile').files[0];if(!file)return toast('Hãy chọn tệp CSV.');let txt=await file.text(),lines=txt.replace(/^\uFEFF/,'').trim().split(/\r?\n/);if(lines.length<2)return toast('CSV không có dòng dữ liệu.');let sep=lines[0].includes(';')?';':',';let headers=lines.shift().split(sep).map(s=>s.trim().toLowerCase());let ix=k=>headers.indexOf(k);let required=['symbol','date','open','high','low','close','volume'];if(required.some(k=>ix(k)<0))return $('csvStatus').textContent='Thiếu cột. Cần symbol,date,open,high,low,close,volume.';let ok=0,bad=0;for(let line of lines){let cells=line.split(sep).map(s=>s.trim().replace(/^"|"$/g,''));let sym=cells[ix('symbol')]?.toUpperCase(),date=cells[ix('date')];let n=k=>Number(cells[ix(k)]);if(!sym||!/^\d{4}-\d{2}-\d{2}$/.test(date)||required.slice(2).some(k=>!Number.isFinite(n(k)))){bad++;continue}if(!state.stocks.some(s=>s.symbol===sym))state.stocks.push({symbol:sym,name:sym,exchange:'HOSE'});if(!state.candles[sym])state.candles[sym]=[];let x={date,open:n('open'),high:n('high'),low:n('low'),close:n('close'),volume:n('volume'),source:'CSV'};if(x.high<Math.max(x.open,x.close,x.low)||x.low>Math.min(x.open,x.close,x.high)){bad++;continue}state.candles[sym]=state.candles[sym].filter(c=>c.date!==date);state.candles[sym].push(x);ok++}Object.keys(state.candles).forEach(s=>state.candles[s].sort((a,b)=>a.date.localeCompare(b.date)));save();log(`Nhập CSV: ${ok} dòng thành công, ${bad} dòng bỏ qua.`);render();$('csvStatus').textContent=`Đã nhập ${ok} dòng; bỏ qua ${bad} dòng. Kiểm tra lại mã, ngày và đơn vị giá/khối lượng.`;toast('Nhập CSV hoàn tất.')};$('exportData').onclick=()=>download('vietstock-lab-backup.json',JSON.stringify(state,null,2),'application/json');$('clearData').onclick=()=>{if(confirm('Xóa toàn bộ dữ liệu cục bộ của app trên thiết bị này? Không thể hoàn tác.')){localStorage.removeItem(KEY);state=initial();save();render();toast('Đã xóa và khởi tạo lại dữ liệu mẫu.')}};
function showMarketIndices(payload){let names={VNINDEX:'VN-Index',HNXINDEX:'HNX-Index',UPCOMINDEX:'UPCoM-Index'};let el=$('marketIndexList');if(!el)return;let html=[];Object.keys(names).forEach(sym=>{let arr=payload?.indices?.[sym]||[];let x=arr[arr.length-1],p=arr[arr.length-2];let change=x&&p?x.close-p.close:null;let cls=change==null?'':change>=0?'green':'red';html.push(`<div><span class="muted tiny">${names[sym]}</span><b>${x?fmt(x.close,2):'—'}</b><small class="${cls}">${change==null?'Chưa có dữ liệu':`${change>=0?'+':''}${fmt(change,2)} (${pct(change/p.close*100)})`}</small></div>`)});el.innerHTML=html.join('');$('marketUpdatedAt').textContent=payload?.updated_at?`Cập nhật: ${new Date(payload.updated_at).toLocaleString('vi-VN')}`:'Chưa có dữ liệu'}
async function syncMarketData(showMessage=false){let banner=$('dataBanner'),status=$('autoDataStatus');try{if(status)status.textContent='Đang tải data/market.json…';let response=await fetch(`./data/market.json?t=${Date.now()}`,{cache:'no-store'});if(!response.ok)throw new Error(`HTTP ${response.status}`);let payload=await response.json();showMarketIndices(payload);let imported=0,indexImported=0;const indexRows=payload.indices?.VNINDEX;if(Array.isArray(indexRows)&&indexRows.length){const validIndex=indexRows.filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Number.isFinite(+x.close)&&+x.close>0).map(x=>({...x,source:x.source||payload.source||'Market index'}));state.candles.VNINDEX=validIndex.sort((a,b)=>a.date.localeCompare(b.date));indexImported=validIndex.length;}for(let [sym,rows] of Object.entries(payload.stocks||{})){if(!Array.isArray(rows)||!rows.length)continue;/* Do not silently restore a removed ticker from the shared snapshot. */if(!state.stocks.some(x=>x.symbol===sym)&&!(state.validationSymbols||[]).includes(sym))continue;const incoming=rows.map(x=>({...x,source:x.source||payload.source||'CafeF'})).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&[x.open,x.high,x.low,x.close,x.volume].every(v=>Number.isFinite(+v)));
 const userRows=(state.candles[sym]||[]).filter(x=>['CSV','Manual','Người dùng cung cấp'].includes(x.source));
 const merged=new Map(incoming.map(x=>[x.date,x]));
 for(const row of userRows)merged.set(row.date,row);
 state.candles[sym]=Array.from(merged.values()).sort((a,b)=>a.date.localeCompare(b.date));
 const gaps=state.candles[sym].slice(1).map((x,i)=>(new Date(x.date+'T00:00:00')-new Date(state.candles[sym][i].date+'T00:00:00'))/86400000).filter(x=>x>0).sort((a,b)=>a-b);
 const medianGap=gaps.length?gaps[Math.floor(gaps.length/2)]:null;
 const stock=state.stocks.find(x=>x.symbol===sym);if(stock){stock.medianTradingGapDays=medianGap;stock.sparseTrading=medianGap!==null&&medianGap>3}
 imported++;}if(imported||indexImported){save();render();showMarketIndices(payload);let dt=payload.updated_at?new Date(payload.updated_at).toLocaleString('vi-VN'):'chưa rõ thời điểm';let msg=`Đã nạp dữ liệu tự động cho ${imported} mã cổ phiếu${indexImported?' và VN-Index ('+indexImported+' phiên)':''}. Snapshot cập nhật: ${dt}. Nguồn: ${payload.source||'không rõ'}.`;if(banner){banner.className='notice good';banner.textContent=msg}if(status){status.className='notice good';status.textContent=msg+(payload.errors?.length?` Một số mã lỗi nguồn: ${payload.errors.slice(0,3).join('; ')}`:'')}if(showMessage)toast(msg);return true}else{let msg=`Đã đọc snapshot nhưng chưa có chuỗi giá cổ phiếu. ${payload.errors?.slice(0,2).join('; ')||'Chạy GitHub Actions để tạo dữ liệu lần đầu.'}`;if(status)status.textContent=msg;if(banner)banner.textContent=msg;if(showMessage)toast(msg);return false}}catch(err){let msg=`Chưa tải được dữ liệu tự động (${err.message}). Kiểm tra GitHub Actions và tệp data/market.json; app vẫn giữ dữ liệu đang lưu.`;if(status)status.textContent=msg;if(banner){banner.className='notice warn';banner.textContent=msg}if(showMessage)toast(msg);return false}}
window.addEventListener('resize',()=>{let sym=activeSymbol(),m=metrics(sym);drawLine($('miniChart'),m.a||[]);drawProfessionalChart($('priceChart'),m.a||[])});render();syncMarketData(false);
