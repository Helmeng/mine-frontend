<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { DataLine, VideoCamera, FolderOpened, Cpu, DocumentChecked, Expand, Fold, Location, WarningFilled, Edit, Bell } from '@element-plus/icons-vue'
import dayjs from 'dayjs'

import { useAppStore, type MineArea } from '../stores/app'
import { deviceApi, violationEventApi } from '../api'
import type { Device, ViolationEvent } from '../types'

const app = useAppStore()
const route = useRoute()
const router = useRouter()

const now = ref(dayjs().format('YYYY-MM-DD HH:mm:ss'))
setInterval(() => (now.value = dayjs().format('YYYY-MM-DD HH:mm:ss')), 1000)

const activeMenu = computed(() => `/${String(route.path).split('/')[1] || 'dashboard'}`)

const devices = ref<Device[]>([])
const events = ref<ViolationEvent[]>([])
const pollingId = ref<number | null>(null)
const fetching = ref(false)
const editMineNameVisible = ref(false)
const editMineNameValue = ref('')

const kpis = computed(() => {
  const online = devices.value.filter((d) => d.onlineStatus === 1).length
  const offline = devices.value.filter((d) => d.onlineStatus === 0).length
  const maintain = devices.value.filter((d) => d.onlineStatus === 2).length
  const unhandled = events.value.filter((e) => e.status === 0).length
  const total = devices.value.length
  const onlineRate = total > 0 ? online / total : 0
  // Update app store with actual online rate
  if (total > 0) {
    app.onlineRate = onlineRate
  }
  return { online, maintain, offline, unhandled, onlineRate }
})

async function fetchKpiData() {
  if (fetching.value) return
  fetching.value = true
  try {
    const [deviceRes, eventPageRes] = await Promise.all([
      deviceApi.list(),
      violationEventApi.page({ pageNo: 1, pageSize: 1000 }),
    ])
    devices.value = deviceRes
    events.value = eventPageRes.records || []
  } catch (error) {
    console.error(error)
  } finally {
    fetching.value = false
  }
}

onMounted(() => {
  fetchKpiData()
  pollingId.value = window.setInterval(() => {
    fetchKpiData()
  }, 10000)
})

onBeforeUnmount(() => {
  if (pollingId.value !== null) {
    window.clearInterval(pollingId.value)
    pollingId.value = null
  }
})

function nav(path: string) {
  router.push(path)
}

function areaLabel(a: MineArea) {
  return a
}

function handleLogout() {
  localStorage.removeItem('token')
  localStorage.removeItem('userInfo')
  router.push('/login')
}

function openEditMineName() {
  editMineNameValue.value = app.mineName
  editMineNameVisible.value = true
}

function saveMineName() {
  const name = editMineNameValue.value.trim()
  if (name) {
    app.setMineName(name)
  }
  editMineNameVisible.value = false
}
</script>

<template>
  <div class="app-shell">
    <aside class="app-sider" :class="{ collapsed: app.sidebarCollapsed }">
      <div class="brand" @click="nav('/dashboard')" title="返回态势总览">
        <div class="logo">AI</div>
        <div v-if="!app.sidebarCollapsed" class="brand-text">
          <div class="brand-title">三瑞科技</div>
          <div class="brand-sub">管理中控平台</div>
        </div>
      </div>

      <el-menu
        class="menu"
        :default-active="activeMenu"
        :collapse="app.sidebarCollapsed"
        router
      >
        <el-menu-item index="/dashboard">
          <el-icon><DataLine /></el-icon>
          <span>态势总览</span>
        </el-menu-item>
        <el-menu-item index="/live">
          <el-icon><VideoCamera /></el-icon>
          <span>实时监控</span>
        </el-menu-item>
        <el-menu-item index="/playback">
          <el-icon><FolderOpened /></el-icon>
          <span>视频回放</span>
        </el-menu-item>
        <el-menu-item index="/devices">
          <el-icon><Cpu /></el-icon>
          <span>设备管理</span>
        </el-menu-item>
        <el-menu-item index="/area">
          <el-icon><Location /></el-icon>
          <span>区域管理</span>
        </el-menu-item>
        <el-menu-item index="/department">
          <el-icon><FolderOpened /></el-icon>
          <span>部门管理</span>
        </el-menu-item>
        <el-menu-item index="/employee">
          <el-icon><DataLine /></el-icon>
          <span>员工管理</span>
        </el-menu-item>
        <el-menu-item index="/violation-event">
          <el-icon><WarningFilled /></el-icon>
          <span>异常事件</span>
        </el-menu-item>
        <el-menu-item index="/violation-handle">
          <el-icon><DocumentChecked /></el-icon>
          <span>异常处理</span>
        </el-menu-item>
      </el-menu>

      <div class="sider-footer" v-if="!app.sidebarCollapsed">
        <div class="kv">
          <span class="k">在线率</span>
          <span class="v">{{ Math.round(app.onlineRate * 1000) / 10 }}%</span>
        </div>
        <div class="kv">
          <span class="k">当班</span>
          <span class="v">
            <el-button link type="primary" @click="app.toggleShift()">{{ app.shift }}</el-button>
          </span>
        </div>
      </div>
    </aside>

    <main class="app-main">
      <header class="app-topbar">
        <div class="topbar-left">
          <el-button class="icon-btn" text @click="app.toggleSidebar()">
            <el-icon size="18">
              <Fold v-if="!app.sidebarCollapsed" />
              <Expand v-else />
            </el-icon>
          </el-button>
          <div class="mine-name" @click="openEditMineName" title="点击修改矿区名称">
            {{ app.mineName }}
            <el-icon class="edit-icon"><Edit /></el-icon>
          </div>
        </div>

        <div class="topbar-right">
          <div class="time">{{ now }}</div>
          <el-badge :value="kpis.unhandled" :max="99" class="notification-badge">
            <el-button class="icon-btn" text @click="nav('/violation-event')">
              <el-icon size="18"><Bell /></el-icon>
            </el-button>
          </el-badge>
          <el-avatar size="small">值</el-avatar>
        </div>
      </header>

      <div class="app-content">
        <div class="page-head">
          <div class="page-title">{{ (route.meta.title as string) || '三瑞科技管理中控平台' }}</div>
          <div class="page-kpis">
            <el-tag type="success">在线 {{ kpis.online }}</el-tag>
            <el-tag type="info">维护 {{ kpis.maintain }}</el-tag>
            <el-tag type="danger">离线 {{ kpis.offline }}</el-tag>
            <el-tag type="warning">未处理告警 {{ kpis.unhandled }}</el-tag>
          </div>
        </div>

        <router-view />
      </div>
    </main>

    <el-dialog v-model="editMineNameVisible" title="修改矿区名称" width="400px">
      <el-input v-model="editMineNameValue" placeholder="请输入矿区名称" />
      <template #footer>
        <el-button @click="editMineNameVisible = false">取消</el-button>
        <el-button type="primary" @click="saveMineName">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.app-shell {
  height: 100vh;
  display: flex;
  background: var(--app-bg);
  color: var(--app-text);
}

.app-sider {
  width: 252px;
  background: var(--sider-bg);
  border-right: 1px solid var(--app-border);
  display: flex;
  flex-direction: column;
  transition: width 0.2s ease;
}

.app-sider.collapsed {
  width: 72px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 14px 10px;
  cursor: pointer;
  user-select: none;
}
.logo {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: linear-gradient(135deg, #1677ff, #22c55e);
  display: grid;
  place-items: center;
  font-weight: 800;
  color: #fff;
  letter-spacing: 0.6px;
}
.brand-title {
  font-weight: 700;
  line-height: 1.1;
}
.brand-sub {
  font-size: 12px;
  opacity: 0.75;
  margin-top: 2px;
}

.menu {
  border-right: none;
  background: transparent;
  padding: 6px 8px;
  flex: 1;
}

.sider-footer {
  padding: 10px 14px 14px;
  border-top: 1px solid var(--app-border);
  opacity: 0.9;
}
.kv {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
}
.kv .k {
  font-size: 12px;
  opacity: 0.75;
}
.kv .v {
  font-weight: 600;
}

.app-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.app-topbar {
  height: 56px;
  background: var(--topbar-bg);
  border-bottom: 1px solid var(--app-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px;
}
.topbar-left,
.topbar-right {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.mine-name {
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
}
.edit-icon {
  font-size: 14px;
  opacity: 0.6;
}
.mine-name:hover .edit-icon {
  opacity: 1;
}
.divider {
  width: 1px;
  height: 18px;
  background: var(--app-border);
}
.time {
  font-size: 12px;
  opacity: 0.78;
  white-space: nowrap;
}
.icon-btn {
  color: var(--app-text);
}

.app-content {
  padding: 14px;
  overflow: auto;
}
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.page-title {
  font-size: 18px;
  font-weight: 800;
}
.page-kpis {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
}
.page-kpis .el-tag {
  white-space: nowrap;
}
.notification-badge {
  flex-shrink: 0;
}
.notification-badge :deep(.el-badge__content) {
  white-space: nowrap;
}
</style>
