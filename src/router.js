import { createRouter, createWebHistory } from 'vue-router';
import StudyWorkspace from './pages/StudyWorkspace.vue';
import catalog from '../data/topics.json';

const subjects = Object.keys(catalog).join('|');
const subjectPath = `/:subject(${subjects})`;

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/overview' },
    { path: '/index.html', redirect: '/overview' },
    { path: '/overview', name: 'overview', component: StudyWorkspace },
    { path: subjectPath, name: 'collection', component: StudyWorkspace },
    { path: subjectPath + '/edit/:id([-a-zA-Z0-9_]+)', name: 'editor', component: StudyWorkspace },
    { path: '/review', name: 'review', component: StudyWorkspace },
    { path: '/examples', alias: '/format-guide.html', name: 'examples', component: StudyWorkspace },
    { path: '/:pathMatch(.*)*', redirect: '/overview' }
  ]
});
