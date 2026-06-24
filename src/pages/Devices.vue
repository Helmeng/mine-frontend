<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { deviceApi, areaApi, cameraApi } from '../api'
import type { Device, Area, Camera, PageResult } from '../types'

const loading = ref(false)
const list = ref<Device[]>([])
const areas = ref<Area[]>([])
const cameras = ref<Camera[]>([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref()
const saving = ref(false)

const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const conditionType = ref('and')

interface Condition {
  field: string
  value: any
}

const conditions = ref<Condition[]>([
  { field: 'name', value: '' },
])

const fieldDefs = computed(() => [
  { label: '设备SN', value: 'sn', type: 'input' },
  { label: '设备名称', value: 'name', type: 'input' },
  { label: '设备类型', value: 'deviceType', type: 'select', options: [
    { label: '摄像头', value: '摄像头' },
    { label: '传感器', value: '传感器' },
    { label: '显示屏', value: '显示屏' },
  ]},
  { label: '所属区域', value: 'areaId', type: 'select', options: areas.value.map(a => ({ label: a.name, value: a.id })) },
  { label: '安装位置', value: 'installLocation', type: 'input' },
  { label: '运行状态', value: 'onlineStatus', type: 'select', options: [
    { label: '在线', value: 1 },
    { label: '离线', value: 0 },
  ]},
])

function getFieldDef(field: string) {
  return fieldDefs.value.find(f => f.value === field)
}

function addCondition() {
  conditions.value.push({ field: '', value: null })
}

function removeCondition(index: number) {
  conditions.value.splice(index, 1)
}

function onFieldChange(cond: Condition) {
  cond.value = null
}

const form = reactive({
  id: undefined as number | undefined,
  sn: '',
  name: '',
  deviceType: '',
  areaId: null as number | null,
  installLocation: '',
  onlineStatus: 1,
  // camera fields
  cameraId: undefined as number | undefined,
  rtspUrl: '',
  channelNo: 1 as number,
  codec: 'H264',
  rtspUsername: '',
  rtspPassword: '',
})

const formRules = {
  sn: [{ required: true, message: '设备SN不能为空', trigger: 'blur' }],
  name: [{ required: true, message: '设备名称不能为空', trigger: 'blur' }],
  deviceType: [{ required: true, message: '设备类型不能为空', trigger: 'change' }],
  areaId: [{ required: true, message: '请选择所属区域', trigger: 'change' }],
}

async function fetchPage() {
  loading.value = true
  try {
    const params: any = {
      pageNo: currentPage.value,
      pageSize: pageSize.value,
      conditionType: conditionType.value,
    }
    conditions.value.forEach(c => {
      if (c.field && c.value !== '' && c.value !== null && c.value !== undefined) {
        params[c.field] = c.value
      }
    })
    const res = await deviceApi.page(params)
    list.value = res.records
    total.value = res.total
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

async function fetchAreas() {
  try {
    areas.value = await areaApi.list()
  } catch (error) {
    console.error(error)
  }
}

async function fetchCameras() {
  try {
    cameras.value = await cameraApi.list()
  } catch (error) {
    console.error(error)
  }
}

function getCameraForDevice(deviceId: number): Camera | undefined {
  return cameras.value.find(c => c.deviceId === deviceId)
}

function handleSearch() {
  currentPage.value = 1
  fetchPage()
}

function handleReset() {
  conditions.value = [
    { field: 'name', value: '' },
  ]
  conditionType.value = 'and'
  currentPage.value = 1
  fetchPage()
}

function resetForm() {
  form.id = undefined
  form.sn = ''
  form.name = ''
  form.deviceType = ''
  form.areaId = null
  form.installLocation = ''
  form.onlineStatus = 1
  form.cameraId = undefined
  form.rtspUrl = ''
  form.channelNo = 1
  form.codec = 'H264'
  form.rtspUsername = ''
  form.rtspPassword = ''
}

function add() {
  isEdit.value = false
  resetForm()
  dialogVisible.value = true
}

function edit(row: Device) {
  isEdit.value = true
  form.id = row.id
  form.sn = row.sn
  form.name = row.name
  form.deviceType = row.deviceType
  form.areaId = row.areaId
  form.installLocation = row.installLocation || ''
  form.onlineStatus = row.onlineStatus
  const cam = getCameraForDevice(row.id)
  if (cam) {
    form.cameraId = cam.id
    form.rtspUrl = cam.rtspUrl || ''
    form.channelNo = cam.channelNo || 1
    form.codec = cam.codec || 'H264'
    form.rtspUsername = cam.rtspUsername || ''
    form.rtspPassword = cam.rtspPassword || ''
  } else {
    form.cameraId = undefined
    form.rtspUrl = ''
    form.channelNo = 1
    form.codec = 'H264'
    form.rtspUsername = ''
    form.rtspPassword = ''
  }
  dialogVisible.value = true
}

async function save() {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
  } catch {
    return
  }
  if (form.deviceType === '摄像头' && !form.rtspUrl) {
    ElMessage.warning('摄像头设备必须填写RTSP地址')
    return
  }
  saving.value = true
  try {
    let deviceId: number | undefined
    if (isEdit.value && form.id) {
      deviceId = form.id
      await deviceApi.update(form.id, {
        sn: form.sn, name: form.name, deviceType: form.deviceType,
        areaId: form.areaId, installLocation: form.installLocation, onlineStatus: form.onlineStatus,
      })
    } else {
      await deviceApi.create({
        sn: form.sn, name: form.name, deviceType: form.deviceType,
        areaId: form.areaId!, installLocation: form.installLocation, onlineStatus: form.onlineStatus,
      })
      // create API returns boolean, need to find the new device ID
      if (form.deviceType === '摄像头') {
        const devList = await deviceApi.list()
        const found = devList.find(d => d.sn === form.sn && d.name === form.name)
        deviceId = found?.id
      }
    }
    // handle camera record
    if (form.deviceType === '摄像头' && deviceId) {
      const camData = {
        rtspUrl: form.rtspUrl,
        channelNo: form.channelNo,
        codec: form.codec,
        rtspUsername: form.rtspUsername,
        rtspPassword: form.rtspPassword,
        deviceId,
      }
      if (form.cameraId) {
        await cameraApi.update(form.cameraId, camData)
      } else {
        await cameraApi.create(camData)
      }
    } else if (form.cameraId) {
      // device type changed away from 摄像头, delete the camera record
      await cameraApi.delete(form.cameraId)
    }
    ElMessage.success(isEdit.value ? '更新成功' : '创建成功')
    dialogVisible.value = false
    fetchAreas()
    fetchCameras()
    fetchPage()
  } catch (error) {
    console.error(error)
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: Device) {
  try {
    await ElMessageBox.confirm(
      `确定要删除设备「${row.name}」吗？此操作不可恢复`,
      '删除确认',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' }
    )
    await deviceApi.delete(row.id)
    // also delete associated camera if exists
    const cam = getCameraForDevice(row.id)
    if (cam) await cameraApi.delete(cam.id)
    ElMessage.success('删除成功')
    fetchAreas()
    fetchCameras()
    fetchPage()
  } catch (error) {
    if (error !== 'cancel') {
      console.error(error)
    }
  }
}

function getStatusText(status: number) {
  const map: Record<number, string> = { 1: '在线', 0: '离线' }
  return map[status] || '未知'
}

function getStatusType(status: number) {
  const map: Record<number, string> = { 1: 'success', 0: 'danger' }
  return map[status] || 'info'
}

function handlePageChange(page: number) {
  currentPage.value = page
  fetchPage()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  currentPage.value = 1
  fetchPage()
}

onMounted(() => {
  fetchAreas()
  fetchCameras()
  fetchPage()
})
</script>

<template>
  <div class="page-wrap">
    <!-- 动态查询条件 -->
    <el-card shadow="never" class="search-card">
      <div class="condition-header">
        <span class="condition-title">筛选条件</span>
        <el-radio-group v-model="conditionType" size="small">
          <el-radio-button label="and">且(AND)</el-radio-button>
          <el-radio-button label="or">或(OR)</el-radio-button>
        </el-radio-group>
      </div>
      <div class="condition-list">
        <div v-for="(cond, idx) in conditions" :key="idx" class="condition-row">
          <span v-if="idx > 0" class="condition-connector">{{ conditionType === 'and' ? '且' : '或' }}</span>
          <el-select
            v-model="cond.field"
            placeholder="选择字段"
            class="cond-field"
            @change="onFieldChange(cond)"
          >
            <el-option v-for="f in fieldDefs" :key="f.value" :label="f.label" :value="f.value" />
          </el-select>
          <template v-if="cond.field">
            <el-select
              v-if="getFieldDef(cond.field)?.type === 'select'"
              v-model="cond.value"
              :placeholder="getFieldDef(cond.field)?.label"
              clearable
              class="cond-value"
            >
              <el-option
                v-for="opt in (getFieldDef(cond.field)?.options || [])"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
            <el-input
              v-else
              v-model="cond.value"
              :placeholder="getFieldDef(cond.field)?.label"
              clearable
              class="cond-value"
            />
          </template>
          <el-button
            v-if="conditions.length > 1"
            :icon="'Delete'"
            circle
            size="small"
            type="danger"
            plain
            @click="removeCondition(idx)"
          />
        </div>
      </div>
      <div class="condition-actions">
        <el-button size="small" @click="addCondition">+ 添加条件</el-button>
        <el-button type="primary" size="small" @click="handleSearch">查询</el-button>
        <el-button size="small" @click="handleReset">重置</el-button>
      </div>
    </el-card>

    <!-- 数据表格 -->
    <el-card shadow="never">
      <div class="table-toolbar">
        <span class="table-title">设备列表</span>
        <el-button type="primary" @click="add">新增设备</el-button>
      </div>
      <el-table :data="list" v-loading="loading" size="small" style="width: 100%" stripe>
        <el-table-column type="index" label="序号" width="60" :index="(i: number) => (currentPage - 1) * pageSize + i + 1" />
        <el-table-column prop="name" label="设备名称" min-width="160" show-overflow-tooltip />
        <el-table-column prop="sn" label="设备编号" width="140" show-overflow-tooltip />
        <el-table-column prop="deviceType" label="设备类型" width="100" />
        <el-table-column label="所在区域" width="120">
          <template #default="{ row }">
            {{ areas.find(a => a.id === row.areaId)?.name || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="实时状态" width="100">
          <template #default="{ row }">
            <el-tag size="small" :type="getStatusType(row.onlineStatus)" effect="dark">
              {{ getStatusText(row.onlineStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="RTSP地址" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.deviceType === '摄像头' ? (getCameraForDevice(row.id)?.rtspUrl || '-') : '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="lastHeartbeat" label="最后上报时间" width="170" />
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="edit(row)">编辑</el-button>
            <el-button link type="danger" size="small" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-wrap">
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          @current-change="handlePageChange"
          @size-change="handleSizeChange"
        />
      </div>
    </el-card>

    <!-- 新增/编辑 Dialog -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑设备' : '新增设备'" width="580px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="110px">
        <el-form-item label="设备SN" prop="sn">
          <el-input v-model="form.sn" placeholder="请输入设备SN编号" />
        </el-form-item>
        <el-form-item label="设备名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入设备名称" />
        </el-form-item>
        <el-form-item label="设备类型" prop="deviceType">
          <el-select v-model="form.deviceType" placeholder="请选择设备类型" style="width: 100%">
            <el-option label="摄像头" value="摄像头" />
            <el-option label="传感器" value="传感器" />
            <el-option label="显示屏" value="显示屏" />
          </el-select>
        </el-form-item>
        <el-form-item label="所属区域" prop="areaId">
          <el-select v-model="form.areaId" placeholder="请选择区域" style="width: 100%">
            <el-option v-for="item in areas" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="安装位置">
          <el-input v-model="form.installLocation" placeholder="请输入安装位置" />
        </el-form-item>
        <el-form-item label="运行状态">
          <el-radio-group v-model="form.onlineStatus">
            <el-radio :label="1">在线</el-radio>
            <el-radio :label="0">离线</el-radio>
          </el-radio-group>
        </el-form-item>
        <!-- 摄像头专属字段 -->
        <template v-if="form.deviceType === '摄像头'">
          <el-divider content-position="left">摄像头配置</el-divider>
          <el-form-item label="RTSP地址" :rules="[{ required: true, message: 'RTSP地址不能为空', trigger: 'blur' }]">
            <el-input v-model="form.rtspUrl" placeholder="rtsp://host:port/path" />
          </el-form-item>
          <el-form-item label="通道号">
            <el-input-number v-model="form.channelNo" :min="1" :max="999" style="width: 100%" />
          </el-form-item>
          <el-form-item label="编码格式">
            <el-select v-model="form.codec" style="width: 100%">
              <el-option label="H264" value="H264" />
              <el-option label="H265" value="H265" />
              <el-option label="MJPEG" value="MJPEG" />
            </el-select>
          </el-form-item>
          <el-form-item label="RTSP用户名">
            <el-input v-model="form.rtspUsername" placeholder="可选，RTSP认证用户名" />
          </el-form-item>
          <el-form-item label="RTSP密码">
            <el-input v-model="form.rtspPassword" type="password" placeholder="可选，RTSP认证密码" show-password />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-wrap {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.search-card :deep(.el-card__body) {
  padding-bottom: 10px;
}
.condition-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.condition-title {
  font-size: 14px;
  font-weight: 600;
}
.condition-list {
  display: flex;
  flex-direction: column;
  gap: 0;
}
.condition-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px dashed var(--app-border, #303030);
}
.condition-row:last-child {
  border-bottom: none;
}
.condition-connector {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 600;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  flex-shrink: 0;
}
.cond-field {
  width: 140px;
  flex-shrink: 0;
}
.cond-value {
  width: 180px;
  flex-shrink: 0;
}
.condition-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding-top: 8px;
  border-top: 1px solid var(--app-border, #303030);
}
.table-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
.table-title {
  font-size: 15px;
  font-weight: 600;
}
.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
