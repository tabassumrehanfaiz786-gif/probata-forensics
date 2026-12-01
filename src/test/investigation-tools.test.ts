import { describe, it, expect } from 'vitest';
import { evaluateAlternatives } from '@/lib/forge/adversarial';
import { expertGaps, buildExpertDraft } from '@/lib/forge/expert';
import { nexusMetrics } from '@/lib/forge/nexus';
import { getScenarios } from '@/lib/forge/scenarios';
import { runDetector } from '@/lib/forge/detection';
import { buildEvidencePackage, sha256 } from '@/lib/forge/evidence';
import { DEFAULT_SETTINGS, type Scenario } from '@/lib/forge/types';
function scenario():Scenario {const s=getScenarios()[0];if(!s)throw new Error('Missing fixture');return s;}
const details={name:'Independent expert',qualifications:'Market microstructure researcher',instructions:'Review supplied records',conflicts:'None declared',custody:'Collected by investigator, transfers not supplied',opinion:'Evidence remains inconclusive'};
const options={role:'analyst' as const,status:'new' as const,generatedAt:new Date('2026-12-01T15:09:00Z'),threshold:60,cap:95,narratives:{},audit:[]};
describe('alternative explanations',()=>{
 it('does not infer hedging from a single venue',()=>{expect(evaluateAlternatives(scenario()).find(x=>x.id==='hedging')?.status).toBe('inconclusive');});
 it('recognizes regular execution as compatible, never established',()=>{const s=scenario();s.trades=Array.from({length:20},(_,i)=>({id:String(i),ts:i*1000,buyer:'a',seller:'b',price:100,size:1,ref:`trade-${i}`}));expect(evaluateAlternatives(s).find(x=>x.id==='execution')?.status).toBe('compatible');});
 it('does not infer quoting from public trade roles',()=>{const s={...scenario(),orders:[]};expect(evaluateAlternatives(s).find(x=>x.id==='market-making')?.status).toBe('inconclusive');});
});
describe('expert report provenance',()=>{
 it('reports all six missing expert fields',()=>{expect(expertGaps({name:'',qualifications:'',instructions:'',conflicts:'',custody:'',opinion:''})).toEqual(['name','qualifications','instructions','conflicts','custody','opinion']);});
 it('preserves the evidence hash and never certifies a report with complete fields',async()=>{const s=scenario();const p=await buildEvidencePackage(runDetector(s,DEFAULT_SETTINGS),s,options);const report=buildExpertDraft(p,details,evaluateAlternatives(s));expect(report).toContain(p.auditTrail.packageHash);expect(report).toContain('PENDING EXPERT REVIEW');expect(report).toContain('not certified CPR-compliant');expect(await sha256(report+'modified')).not.toBe(await sha256(report));});
 it('labels real promoted tape correctly inside its sealed package',async()=>{const s={...scenario(),live:{promotedAt:1,alerts:['churn'],tickCount:50}};const p=await buildEvidencePackage(runDetector(s,DEFAULT_SETTINGS),s,options);expect(p.auditTrail.dataSources[0]?.mode).toBe('Real public trade snapshot (anonymous participants)');const computed=await sha256(JSON.stringify({...p,auditTrail:{...p.auditTrail,packageHash:''}}));expect(computed).toBe(p.auditTrail.packageHash);});
});
describe('cross-venue measurements',()=>{
 it('computes basis, spread and depth imbalance from paired inputs',()=>{const m=nexusMetrics({receivedAt:1,dex:{price:101,liquidity:null,volume5m:null,source:'dex'},cex:{price:100,bid:99,ask:101,bidDepth:75,askDepth:25,source:'cex'}});expect(m.basisBps).toBeCloseTo(100);expect(m.spreadBps).toBe(200);expect(m.imbalance).toBe(.5);});
 it('does not fabricate imbalance when depth is absent',()=>{expect(nexusMetrics({receivedAt:1,dex:{price:100,liquidity:null,volume5m:null,source:'dex'},cex:{price:100,bid:100,ask:100,bidDepth:0,askDepth:0,source:'cex'}}).imbalance).toBeNull();});
});
