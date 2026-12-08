<script setup>
const props=defineProps(['choices','name','showEmpty','modelValue']);
const emit=defineEmits(['update:modelValue']);

function toggle(id,checked){
  if(!props.modelValue)return;
  emit('update:modelValue',checked?[...props.modelValue,id]:props.modelValue.filter(topic=>topic!==id));
}
</script>

<template>
<label v-for="choice in choices" :key="choice.id" class="topic-option">
  <input :name="name" type="checkbox" :value="choice.id" :checked="modelValue?.includes(choice.id)"
    @change="toggle(choice.id,$event.target.checked)">
  <span>{{ choice.label }}</span>
</label>
<span v-if="showEmpty && !choices.length" class="no-topics">暂无题目类别</span>
</template>
