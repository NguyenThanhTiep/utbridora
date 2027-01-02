import {test,expect} from '@playwright/test';
import {drawerHistory} from '../../src/modules/dataflow/model';
import type {Snapshot,DecisionHistoryEvent} from '../../src/modules/dataflow/contracts';
const base={reason:'Lý do đã xác nhận',actorRef:'actor',occurredAt:'2027-01-02T00:00:00Z'};
const events:DecisionHistoryEvent[]=[{...base,targetKind:'EVIDENCE',targetId:'e1',action:'LINK',linkedWorkId:'w1'}, {...base,targetKind:'WORK',targetId:'w1',action:'EXCLUDE'}, {...base,targetKind:'WORK',targetId:'w2',action:'RESTORE'}];
const rows:Snapshot[]=[{snapshotId:'s2',snapshotVersion:2,snapshotKind:'REPORT_READY',confirmedAt:base.occurredAt,events}];
test('Metadata projection: work drawer keeps its decisions and explicit linked evidence only',()=>{const selected=drawerHistory(rows,{kind:'WORK',id:'w1'});expect(selected.map(x=>x.action)).toEqual(['LINK','EXCLUDE']);expect(selected.every(x=>x.snapshotVersion===2)).toBeTruthy();expect(selected.some(x=>x.targetId==='w2')).toBeFalsy();});
test('Metadata projection: evidence shows its own link and parent-work selection, without unrelated work history',()=>{const selected=drawerHistory(rows,{kind:'EVIDENCE',id:'e1',workId:'w1'});expect(selected.map(x=>x.action)).toEqual(['LINK','EXCLUDE']);expect(selected.every(x=>x.reason===base.reason&&x.actorRef==='actor')).toBeTruthy();});
test('Metadata projection: absent historical metadata stays unknown, and input snapshots remain unchanged',()=>{const saved=JSON.stringify(rows);expect(drawerHistory([{...rows[0],events:undefined}],{kind:'WORK',id:'w1'})).toEqual([]);drawerHistory(rows,{kind:'WORK',id:'w1'});expect(JSON.stringify(rows)).toBe(saved);});
