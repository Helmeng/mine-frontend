<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import dayjs from 'dayjs'
import { useAppStore } from '../stores/app'
import { areaApi, cameraApi, deviceApi, violationEventApi, violationEventHandleApi } from '../api'
import type { Area, Camera, Device, ViolationEvent, ViolationEventHandle } from '../types'

import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart, BarChart, PieChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'

use([CanvasRenderer, LineChart, BarChart, PieChart, GridComponent, TooltipComponent, LegendComponent])

const app = useAppStore()
const loading = ref(false)
const pollingId = ref<number | null>(null)
const fetching = ref(false)
const selectedScope = ref<string>('')

const areas = ref<Area[]>([])
const devices = ref<Device[]>([])
const cameras = ref<Camera[]>([])
const events = ref<ViolationEvent[]>([])
const handles = ref<ViolationEventHandle[]>([])

const selectedArea = computed(() => {
  if (selectedScope.value === 'ALL') return null
  return areas.value.find((a) => a.name === selectedScope.value) || null
})
const selectedAreaId = computed(() => selectedArea.value?.id ?? null)
const areaOptions = computed(() => ['ALL', ...areas.value.map((a) => a.name)])

const devicesInScope = computed(() => {
  if (!selectedAreaId.value) return devices.value
  return devices.value.filter((d) => d.areaId === selectedAreaId.value)
})

const deviceIdSet = computed(() => new Set(devicesInScope.value.map((d) => d.id)))

const camerasInScope = computed(() => {
  if (!selectedAreaId.value) return cameras.value
  return cameras.value.filter((c) => deviceIdSet.value.has(c.deviceId))
})

const eventsInScope = computed(() => {
  if (!selectedAreaId.value) return events.value
  return events.value.filter((e) => e.areaId === selectedAreaId.value)
})

const recentEvents = computed(() => {
  return [...eventsInScope.value]
    .sort((a, b) => dayjs(b.occurTime).valueOf() - dayjs(a.occurTime).valueOf())
    .slice(0, 8)
})

const kpi = computed(() => {
  const totalDevices = devicesInScope.value.length
  const onlineDevices = devicesInScope.value.filter((d) => d.onlineStatus === 1).length
  const offlineDevices = totalDevices - onlineDevices
  const onlineRate = totalDevices ? Math.round((onlineDevices / totalDevices) * 1000) / 10 : 0

  const pendingCount = eventsInScope.value.filter((e) => e.status === 0).length
  const severeCount = eventsInScope.value.filter((e) => e.eventLevel >= 2).length
  const closedCount = eventsInScope.value.filter((e) => e.status !== 0).length

  const scopedEvents = eventsInScope.value
  const scopedEventIds = new Set(scopedEvents.map((e) => e.id))
  const scopedHandles = handles.value.filter((h) => scopedEventIds.has(h.eventId))

  const todayStart = dayjs().startOf('day')
  const handledTodayEventIds = new Set<number>()
  scopedHandles.forEach((h) => {
    if (dayjs(h.createdAt).isAfter(todayStart)) {
      handledTodayEventIds.add(h.eventId)
    }
  })
  const todayClosed = handledTodayEventIds.size

  const firstHandleByEvent = new Map<number, ViolationEventHandle>()
  scopedHandles.forEach((h) => {
    const prev = firstHandleByEvent.get(h.eventId)
    if (!prev || dayjs(h.createdAt).isBefore(dayjs(prev.createdAt))) {
      firstHandleByEvent.set(h.eventId, h)
    }
  })

  const recentStart = dayjs().subtract(24, 'hour')
  const responseMinutes = scopedEvents
    .map((event) => {
      const firstHandle = firstHandleByEvent.get(event.id)
      if (!firstHandle) return null

      const firstAt = dayjs(firstHandle.createdAt)
      const occurAt = dayjs(event.occurTime)
      if (!firstAt.isValid() || !occurAt.isValid()) return null
      if (!firstAt.isAfter(recentStart)) return null

      const diff = firstAt.diff(occurAt, 'minute')
      return diff >= 0 && diff <= 24 * 60 ? diff : null
    })
    .filter((v): v is number => v !== null)

  const avgHandleMinutes = responseMinutes.length
    ? Math.round(responseMinutes.reduce((sum, item) => sum + item, 0) / responseMinutes.length)
    : 0

  return {
    totalDevices,
    totalCameras: camerasInScope.value.length,
    onlineDevices,
    offlineDevices,
    onlineRate,
    pendingCount,
    severeCount,
    closedCount,
    todayClosed,
    avgHandleMinutes,
  }
})

const trendOption = computed(() => {
  const labels = Array.from({ length: 7 }).map((_, idx) => dayjs().subtract(6 - idx, 'day').format('MM-DD'))
  const scopedEvents = eventsInScope.value

  const level1Series = labels.map((d) => scopedEvents.filter((e) => dayjs(e.occurTime).format('MM-DD') === d && e.eventLevel === 1).length)
  const level2Series = labels.map((d) => scopedEvents.filter((e) => dayjs(e.occurTime).format('MM-DD') === d && e.eventLevel === 2).length)
  const level3Series = labels.map((d) => scopedEvents.filter((e) => dayjs(e.occurTime).format('MM-DD') === d && e.eventLevel === 3).length)
  const allSeries = labels.map((d) => scopedEvents.filter((e) => dayjs(e.occurTime).format('MM-DD') === d).length)

  return {
    tooltip: { trigger: 'axis' },
    legend: { textStyle: { color: 'rgba(226, 232, 240, 0.82)' } },
    grid: { left: 28, right: 16, top: 40, bottom: 20 },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.25)' } },
      axisLabel: { color: 'rgba(226, 232, 240, 0.7)' },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: { color: 'rgba(226, 232, 240, 0.7)' },
      splitLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.14)' } },
    },
    series: [
      { name: '全部事件', type: 'line', smooth: true, data: allSeries, color: '#60a5fa' },
      { name: '一般', type: 'line', smooth: true, data: level1Series, color: '#22c55e' },
      { name: '严重', type: 'line', smooth: true, data: level2Series, color: '#f59e0b' },
      { name: '重大', type: 'line', smooth: true, data: level3Series, color: '#ef4444' },
    ],
  }
})

const statusPieOption = computed(() => {
  const count = {
    pending: eventsInScope.value.filter((e) => e.status === 0).length,
    done: eventsInScope.value.filter((e) => e.status === 1).length,
    falseAlarm: eventsInScope.value.filter((e) => e.status === 2).length,
    ignored: eventsInScope.value.filter((e) => e.status === 3).length,
  }
  return {
    tooltip: { trigger: 'item' },
    legend: { right: 10, top: 'middle', orient: 'vertical', textStyle: { color: 'rgba(226, 232, 240, 0.92)', fontSize: 13 } },
    series: [
      {
        type: 'pie',
        radius: ['45%', '70%'],
        center: ['40%', '50%'],
        label: {
          color: 'rgba(226, 232, 240, 0.92)',
          fontSize: 13,
          formatter: '{b}\n{d}%',
        },
        labelLine: {
          lineStyle: { color: 'rgba(226, 232, 240, 0.4)' },
        },
        data: [
          { name: '待处理', value: count.pending, itemStyle: { color: '#f59e0b' } },
          { name: '已处理', value: count.done, itemStyle: { color: '#22c55e' } },
          { name: '误报', value: count.falseAlarm, itemStyle: { color: '#94a3b8' } },
          { name: '已忽略', value: count.ignored, itemStyle: { color: '#6366f1' } },
        ],
      },
    ],
  }
})

const areaRiskOption = computed(() => {
  const areaNameMap = new Map(areas.value.map((a) => [a.id, a.name]))
  const counts = new Map<string, number>()
  eventsInScope.value.forEach((e) => {
    const name = areaNameMap.get(e.areaId) || `区域#${e.areaId}`
    counts.set(name, (counts.get(name) || 0) + 1)
  })

  const ranking = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)

  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 100, right: 18, top: 16, bottom: 20 },
    xAxis: {
      type: 'value',
      axisLabel: { color: 'rgba(226, 232, 240, 0.7)' },
      splitLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.14)' } },
    },
    yAxis: {
      type: 'category',
      data: ranking.map((i) => i[0]),
      axisLabel: { color: 'rgba(226, 232, 240, 0.76)' },
    },
    series: [
      {
        type: 'bar',
        data: ranking.map((i) => i[1]),
        itemStyle: {
          borderRadius: [0, 8, 8, 0],
          color: '#3b82f6',
        },
      },
    ],
  }
})

function areaName(areaId: number) {
  return areas.value.find((a) => a.id === areaId)?.name || '-'
}

function levelText(level: number) {
  return ({ 1: '一般', 2: '严重', 3: '重大' } as Record<number, string>)[level] || '未知'
}

function statusText(status: number) {
  return ({ 0: '待处理', 1: '已处理', 2: '误报', 3: '已忽略' } as Record<number, string>)[status] || '未知'
}

function statusType(status: number) {
  return ({ 0: 'warning', 1: 'success', 2: 'info', 3: 'primary' } as Record<number, string>)[status] || 'info'
}

function areaOptionLabel(value: string) {
  return value === 'ALL' ? '总览（全区域）' : value
}

function changeArea(value: string) {
  selectedScope.value = value
  if (value !== 'ALL') {
    app.setArea(value as any)
  }
}

async function fetchDashboardData(showLoading = false) {
  if (fetching.value) return
  fetching.value = true
  if (showLoading) loading.value = true
  try {
    const [areaRes, deviceRes, cameraRes, eventPageRes, handlePageRes] = await Promise.all([
      areaApi.list(),
      deviceApi.list(),
      cameraApi.list(),
      violationEventApi.page({ pageNo: 1, pageSize: 1000 }),
      violationEventHandleApi.page({ pageNo: 1, pageSize: 1000 }),
    ])

    areas.value = areaRes
    devices.value = deviceRes
    cameras.value = cameraRes
    events.value = eventPageRes.records || []
    handles.value = handlePageRes.records || []

    app.onlineRate = kpi.value.onlineRate / 100
  } catch (error) {
    console.error(error)
    if (showLoading) {
      ElMessage.error('态势数据加载失败')
    }
  } finally {
    fetching.value = false
    if (showLoading) loading.value = false
  }
}

onMounted(() => {
  selectedScope.value = app.currentArea
  fetchDashboardData(true)
  pollingId.value = window.setInterval(() => {
    fetchDashboardData(false)
  }, 10000)
})

onBeforeUnmount(() => {
  if (pollingId.value !== null) {
    window.clearInterval(pollingId.value)
    pollingId.value = null
  }
})
</script>

<template>
  <div class="dashboard" v-loading="loading" element-loading-background="rgba(9, 19, 40, 0.45)">
    <el-card class="hero" shadow="never">
      <div class="hero-top">
        <div>
          <div class="hero-title">矿区态势智能总览</div>
          <div class="hero-sub">当前区域：{{ selectedArea?.name || '总览（全区域）' }} · 数据实时聚合于设备、摄像头、异常事件与处置记录</div>
        </div>
        <div class="hero-actions">
          <el-select
            :model-value="selectedScope"
            size="small"
            style="width: 170px"
            @update:model-value="changeArea"
          >
            <el-option v-for="name in areaOptions" :key="name" :label="areaOptionLabel(name)" :value="name" />
          </el-select>
          <el-tag size="small" type="success">在线率 {{ kpi.onlineRate }}%</el-tag>
          <el-tag size="small" type="info">实时刷新 1s</el-tag>
        </div>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">接入设备</div>
          <div class="kpi-value">{{ kpi.totalDevices }}</div>
          <div class="kpi-sub">摄像头 {{ kpi.totalCameras }} 台</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">在线设备</div>
          <div class="kpi-value good">{{ kpi.onlineDevices }}</div>
          <div class="kpi-sub">离线 {{ kpi.offlineDevices }} 台</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">待处理事件</div>
          <div class="kpi-value warn">{{ kpi.pendingCount }}</div>
          <div class="kpi-sub">高风险 {{ kpi.severeCount }} 起</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">今日处置</div>
          <div class="kpi-value">{{ kpi.todayClosed }}</div>
          <div class="kpi-sub">近24h平均首响 {{ kpi.avgHandleMinutes }} 分钟</div>
        </div>
      </div>
    </el-card>

    <div class="panel-grid">
      <el-card class="panel trend" shadow="never">
        <template #header>
          <div class="panel-head">
            <div class="panel-title">近7天风险趋势</div>
            <div class="muted">重大事件变化与总体风险波动</div>
          </div>
        </template>
        <div class="chart-lg">
          <VChart :option="trendOption" autoresize />
        </div>
      </el-card>

      <el-card class="panel" shadow="never">
        <template #header>
          <div class="panel-head">
            <div class="panel-title">事件状态分布</div>
            <div class="muted">处置闭环健康度</div>
          </div>
        </template>
        <div class="chart-pie">
          <VChart :option="statusPieOption" autoresize />
        </div>
      </el-card>

      <el-card class="panel" shadow="never">
        <template #header>
          <div class="panel-head">
            <div class="panel-title">区域风险热度排名</div>
            <div class="muted">事件数量排名</div>
          </div>
        </template>
        <div class="chart-sm">
          <VChart :option="areaRiskOption" autoresize />
        </div>
      </el-card>
    </div>

    <el-card class="panel" shadow="never">
      <template #header>
        <div class="panel-head">
          <div class="panel-title">最新异常事件（{{ recentEvents.length }}）</div>
          <div class="muted">按发生时间倒序，实时反映风险状态</div>
        </div>
      </template>
      <el-table :data="recentEvents" size="small" style="width: 100%" height="320">
        <el-table-column prop="id" label="事件ID" width="90" />
        <el-table-column prop="eventType" label="事件类型" min-width="140" show-overflow-tooltip />
        <el-table-column label="等级" width="90">
          <template #default="{ row }">
            <el-tag size="small" :type="row.eventLevel === 3 ? 'danger' : row.eventLevel === 2 ? 'warning' : 'info'">
              {{ levelText(row.eventLevel) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="区域" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">{{ areaName(row.areaId) }}</template>
        </el-table-column>
        <el-table-column prop="occurTime" label="发生时间" width="170" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag size="small" :type="statusType(row.status)">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.hero {
  background: radial-gradient(1200px 300px at 10% -10%, rgba(59, 130, 246, 0.26), transparent 65%),
    radial-gradient(800px 220px at 100% -20%, rgba(16, 185, 129, 0.2), transparent 62%),
    rgba(15, 25, 48, 0.82);
  border: 1px solid rgba(148, 163, 184, 0.18);
}
.hero-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.hero-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.hero-title {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.3px;
}
.hero-sub {
  margin-top: 6px;
  font-size: 12px;
  color: rgba(226, 232, 240, 0.72);
}
.kpi-grid {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}
.kpi-card {
  background: rgba(15, 23, 42, 0.56);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 12px;
  padding: 12px;
}
.kpi-label {
  font-size: 12px;
  color: rgba(226, 232, 240, 0.72);
}
.kpi-value {
  margin-top: 6px;
  font-size: 28px;
  line-height: 1;
  font-weight: 900;
}
.kpi-value.good {
  color: #22c55e;
}
.kpi-value.warn {
  color: #f59e0b;
}
.kpi-sub {
  margin-top: 6px;
  font-size: 12px;
  color: rgba(226, 232, 240, 0.62);
}
.panel-grid {
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 14px;
}
.trend {
  grid-row: span 2;
}
.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.panel-title {
  font-weight: 800;
}
.muted {
  font-size: 12px;
  color: rgba(226, 232, 240, 0.62);
}
.chart-lg {
  height: 340px;
}
.chart-sm {
  height: 160px;
}
.chart-pie {
  height: 200px;
}

@media (max-width: 1200px) {
  .kpi-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .panel-grid {
    grid-template-columns: 1fr;
  }
  .trend {
    grid-row: auto;
  }
}
</style>

