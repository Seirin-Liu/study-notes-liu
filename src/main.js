import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router.js';

const app = createApp(App).use(router);
void router.isReady().then(() => app.mount('#app'));
