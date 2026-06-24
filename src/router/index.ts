import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

import AdminLayout from '../layouts/AdminLayout.vue'
import Dashboard from '../pages/Dashboard.vue'
import LiveMonitor from '../pages/LiveMonitor.vue'
import Playback from '../pages/Playback.vue'
import Devices from '../pages/Devices.vue'
import Department from '../pages/Department.vue'
import Employee from '../pages/Employee.vue'
import ViolationEvent from '../pages/ViolationEvent.vue'
import ViolationEventHandle from '../pages/ViolationEventHandle.vue'
import Area from '../pages/Area.vue'
import Login from '../pages/Login.vue'

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    component: Login,
    meta: { title: '登录' },
  },
  {
    path: '/',
    component: AdminLayout,
    redirect: '/dashboard',
    children: [
      { path: 'dashboard', component: Dashboard, meta: { title: '态势总览' } },
      { path: 'live', component: LiveMonitor, meta: { title: '实时监控' } },
      { path: 'playback', component: Playback, meta: { title: '视频回放' } },
      { path: 'devices', component: Devices, meta: { title: '设备管理' } },
      { path: 'area', component: Area, meta: { title: '区域管理' } },
      { path: 'department', component: Department, meta: { title: '部门管理' } },
      { path: 'employee', component: Employee, meta: { title: '员工管理' } },
      { path: 'violation-event', component: ViolationEvent, meta: { title: '异常事件' } },
      { path: 'violation-handle', component: ViolationEventHandle, meta: { title: '异常处理' } },
    ],
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach((to, _from, next) => {
  const token = localStorage.getItem('token')
  if (to.path !== '/login' && !token) {
    next('/login')
  } else {
    next()
  }
})

router.afterEach((to) => {
  const title = typeof to.meta?.title === 'string' ? to.meta.title : '矿山AI安防管理中控平台'
  document.title = `${title} - 矿山AI安防管理中控平台`
})

export default router
