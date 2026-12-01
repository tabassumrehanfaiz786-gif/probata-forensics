export interface NexusSnapshot { receivedAt:number; dex:{price:number; liquidity:number|null; volume5m:number|null; source:string}; cex:{price:number; bid:number; ask:number; bidDepth:number; askDepth:number; source:string} }
export function nexusMetrics(s:NexusSnapshot) {
 const total=s.cex.bidDepth+s.cex.askDepth;
 return {basisBps:(s.dex.price/s.cex.price-1)*10000,spreadBps:(s.cex.ask-s.cex.bid)/s.cex.price*10000,imbalance:total>0?(s.cex.bidDepth-s.cex.askDepth)/total:null};
}
