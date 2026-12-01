import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {Schema} from './formula-engine.mjs';

const validId=id=>typeof id==='string'&&/^[-a-zA-Z0-9_]{1,80}$/.test(id);
const reviewError=(message,status=422)=>Object.assign(Error(message),{status});

function reviewCounts({responses}){
  return {answered:responses.length,correct:responses.filter(response=>response.correct).length};
}

function reviewSummary(record){
  const {id,subject,topics,order,position,questionIds,responses,createdAt,updatedAt}=record;
  return {
    id,subject,topics,order,position,createdAt,updatedAt,total:questionIds.length,
    ...reviewCounts({responses})
  };
}

function reviewDetails(record){
  return {...reviewSummary(record),questionIds:record.questionIds,responses:record.responses};
}

export class ReviewStore {
  constructor(library){
    this.library=library;
    this.directory=path.join(library.directory,'review-history');
    this.queue=Promise.resolve();
    this.countsById=new Map();
    this.statsRevision=randomUUID();
  }

  async read(id){
    if(!validId(id))throw reviewError('复习记录编号不正确。');
    const content=await fs.readFile(path.join(this.directory,id+'.json'),'utf8').catch(error=>{
      if(error.code==='ENOENT')throw reviewError('这次复习记录不存在。',404);
      throw error;
    });
    try{
      const record=JSON.parse(content);
      if(record?.version===1&&record.id===id&&Array.isArray(record.topics)&&Array.isArray(record.questionIds)&&
        Array.isArray(record.responses)&&[record.createdAt,record.updatedAt].every(date=>
          typeof date==='string'&&Number.isFinite(Date.parse(date))
        ))return record;
    }catch{}
    throw reviewError('这次复习记录的文件格式不正确。');
  }

  async details(id){
    return reviewDetails(await this.read(id));
  }

  async recordIds(){
    const files=await fs.readdir(this.directory,{withFileTypes:true}).catch(error=>{
      if(error.code==='ENOENT')return [];
      throw error;
    });
    return files.filter(file=>file.isFile()&&file.name.endsWith('.json'))
      .map(file=>path.basename(file.name,'.json')).filter(validId);
  }

  async stats(){
    const totals={sessions:0,answered:0,correct:0};
    const ids=await this.recordIds();
    const previous=this.countsById;
    const countsById=new Map();
    // Limit open files and reuse counts for records that are unchanged on disk.
    for(let offset=0;offset<ids.length;offset+=32){
      await Promise.all(ids.slice(offset,offset+32).map(async id=>{
        try{
          const file=await fs.stat(path.join(this.directory,id+'.json'),{bigint:true});
          const signature=[file.ino,file.size,file.mtimeNs,file.ctimeNs].join(':');
          const cached=previous.get(id);
          const counts=cached?.signature===signature?cached:{signature,...reviewCounts(await this.read(id))};
          countsById.set(id,counts);
          totals.sessions++;
          totals.answered+=counts.answered;
          totals.correct+=counts.correct;
        }catch(error){
          // A record may disappear while another browser deletes history.
          if(error.code!=='ENOENT'&&error.status!==404)throw error;
        }
      }));
    }
    this.countsById=countsById;
    return totals;
  }

  history(){
    return this.enqueue(async()=>{
      const records=[];
      for(const id of await this.recordIds())records.push(reviewSummary(await this.read(id)));
      return records.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)||b.createdAt.localeCompare(a.createdAt));
    });
  }

  remove(id){
    if(id!==undefined&&!validId(id))throw reviewError('复习记录编号不正确。');
    return this.enqueue(async()=>{
      const ids=id?[id]:await this.recordIds();
      let deleted=0;
      for(const recordId of ids){
        try{
          await fs.unlink(path.join(this.directory,recordId+'.json'));
          if(!deleted)this.statsRevision=randomUUID();
          deleted++;
        }catch(error){
          if(error.code!=='ENOENT')throw error;
        }
      }
      return {deleted};
    });
  }

  async write(record){
    await fs.mkdir(this.directory,{recursive:true});
    const target=path.join(this.directory,record.id+'.json');
    const temp=target+'.'+randomUUID()+'.tmp';
    try{
      await fs.writeFile(temp,JSON.stringify(record)+'\n',{flag:'wx'});
      await fs.rename(temp,target);
    }finally{
      await fs.rm(temp,{force:true});
    }
  }

  enqueue(update){
    const task=this.queue.then(update);
    this.queue=task.catch(()=>{});
    return task;
  }

  create(input){
    const {id,subject,topics,order,questionIds}=input??{};
    if(!validId(id)||(subject!==''&&!Schema.subjects.includes(subject))){
      throw reviewError('请选择有效的复习学科。');
    }
    const allowedTopics=Schema.topics[subject]??[];
    if(!Array.isArray(topics)||topics.length>allowedTopics.length||topics.some(topic=>!allowedTopics.includes(topic))||
      new Set(topics).size!==topics.length||!['sequential','random'].includes(order)){
      throw reviewError('请选择有效的复习学科、类别和顺序。');
    }
    if(!Array.isArray(questionIds)||!questionIds.length||questionIds.length>3000||
      questionIds.some(questionId=>!validId(questionId))||new Set(questionIds).size!==questionIds.length){
      throw reviewError('本次复习须包含 1 至 3000 道不重复的错题。');
    }

    return this.enqueue(async()=>{
      const existing=await this.read(id).catch(error=>{
        if(error.status===404)return null;
        throw error;
      });
      if(existing){
        const fields=['subject','topics','order','questionIds'];
        if(fields.every(key=>JSON.stringify(existing[key])===JSON.stringify(input[key])))return reviewDetails(existing);
        throw reviewError('这次复习已存在，请从历史记录继续。',409);
      }

      await this.library.queue;
      const {questions}=await this.library.read({inspect:false});
      const eligible=new Set(questions.filter(question=>
        question.kind!=='note'&&(!subject||question.subject===subject)&&(!topics.length||topics.includes(question.topic))
      ).map(question=>question.id));
      if(questionIds.some(questionId=>!eligible.has(questionId)))throw reviewError('部分题目已变动，请同步后重新开始复习。',409);

      const now=new Date().toISOString();
      const record={version:1,id,subject,topics,order,questionIds,position:0,responses:[],createdAt:now,updatedAt:now};
      await this.write(record);
      this.statsRevision=randomUUID();
      return reviewDetails(record);
    });
  }

  update(id,input){
    const moving=Object.hasOwn(input??{},'position');
    const answering=Object.hasOwn(input??{},'questionId')&&Object.hasOwn(input??{},'choice');
    if(moving===answering)throw reviewError('请提供复习位置或一项完整的作答结果。');
    return this.enqueue(async()=>{
      const record=await this.read(id);
      if(moving){
        const {position}=input;
        if(!Number.isInteger(position)||position<0||position>=record.questionIds.length){
          throw reviewError('复习题号超出本次范围。');
        }
        if(record.position===position)return reviewDetails(record);
        record.position=position;
      }else{
        const {questionId,choice,answerType,correctAnswer}=input;
        const position=record.questionIds.indexOf(questionId);
        if(position===-1)throw reviewError('这道题不在本次复习中。');
        if(record.responses.some(response=>response.questionId===questionId))return reviewDetails(record);

        await this.library.queue;
        const {questions}=await this.library.read({inspect:false});
        const question=questions.find(item=>item.id===questionId&&item.kind!=='note');
        if(!question)throw reviewError('这道题已从错题本移除。',409);
        if(answerType!==question.answerType||correctAnswer!==(answerType==='text'?null:question.answer)){
          throw reviewError('这道题的答案已更新，请同步后重试。',409);
        }
        const options=answerType==='single-choice'?Schema.optionKeys:
          answerType==='judgment'?Schema.judgmentAnswers:['right','wrong'];
        if(!options.includes(choice))throw reviewError('请选择有效的答案。');

        const correct=choice===(correctAnswer??'right');
        record.responses.push({questionId,choice,correct,correctAnswer});
        record.position=position;
      }

      record.updatedAt=new Date().toISOString();
      await this.write(record);
      if(answering)this.statsRevision=randomUUID();
      return reviewDetails(record);
    });
  }
}
