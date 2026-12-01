import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { NexusSnapshot } from './nexus';
const POOL='0x88e6A0c2dDD26FEEb64F039a2c41296FcB3f5640';
const DEX=`https://api.dexscreener.com/latest/dex/pairs/ethereum/${POOL}`;
const CEX='https://api.exchange.coinbase.com/products/ETH-USD/book?level=2';
const row=z.tuple([z.string(),z.string(),z.number()]);
const book=z.object({bids:z.array(row).min(1),asks:z.array(row).min(1)});
const positive=z.coerce.number().positive().finite();
const pairs=z.object({pairs:z.array(z.object({pairAddress:z.string(),priceUsd:positive,liquidity:z.object({usd:z.number().nonnegative()}).optional(),volume:z.object({m5:z.number().nonnegative()}).optional()}))});
export const readNexus = createServerFn({method:'GET'}).handler(async ():Promise<{snapshot:NexusSnapshot|null;error:string|null}>=>{
 try {
  const get=async(url:string,name:string)=>{const r=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(12000)});if(!r.ok)throw new Error(`${name} returned ${r.status}`);return r.json();};
  const results=await Promise.allSettled([get(DEX,'DEX Screener'),get(CEX,'Coinbase')]);
  const dr=results[0],cr=results[1];
  if(!dr || dr.status==='rejected')return {snapshot:null,error:'DEX Screener unavailable; no paired observation recorded.'};
  if(!cr || cr.status==='rejected')return {snapshot:null,error:'Coinbase unavailable; no paired observation recorded.'};
  const d=pairs.parse(dr.value).pairs.find(p=>p.pairAddress.toLowerCase()===POOL.toLowerCase());
  const c=book.parse(cr.value),bid=positive.parse(c.bids[0]?.[0]),ask=positive.parse(c.asks[0]?.[0]);
  if(!d || ask<bid) return {snapshot:null,error:'Market sources returned invalid paired data.'};
  const depth=(rows:z.infer<typeof row>[])=>rows.slice(0,50).reduce((n,r)=>n+positive.parse(r[1]),0);
  return {error:null,snapshot:{receivedAt:Date.now(),dex:{price:d.priceUsd,liquidity:d.liquidity?.usd??null,volume5m:d.volume?.m5??null,source:DEX},cex:{price:(bid+ask)/2,bid,ask,bidDepth:depth(c.bids),askDepth:depth(c.asks),source:CEX}}};
 }catch{return {snapshot:null,error:'Market observation failed validation or timed out; no synthetic substitute was used.'};}
});
