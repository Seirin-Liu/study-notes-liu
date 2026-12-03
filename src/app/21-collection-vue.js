// 复用打印勾选顺序和各学科的筛选类别。
import { shallowRef } from 'vue';
import { workspace } from './00-core.js';
import { NoteSchema } from './browser-services.js';

export const selectionOrder=shallowRef(new Map());

export function syncCollectionSelection(){
  selectionOrder.value=new Map([...workspace.selectedIds].map((id,index)=>[id,index+1]));
}

export function topicChoices({id,topics}){
  return topics.map(topic=>({id:topic,label:NoteSchema.topicName(id,topic)}));
}
