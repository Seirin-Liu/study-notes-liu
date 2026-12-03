// 数据由题库工作台刷新，视图由首页组件渲染。

import { shallowReactive } from 'vue';
export const overviewDashboard=shallowReactive({
  library:null,
  day:'',
  reviewText:'正在读取复习记录…'
});
