<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { violationEventHandleApi, violationEventApi, employeeApi } from '../api'
import type { ViolationEventHandle, ViolationEvent, Employee, PageResult } from '../types'

const loading = ref(false)
const list = ref<ViolationEventHandle[]>([])
const events = ref<ViolationEvent[]>([])
const employees = ref<Employee[]>([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref()
const saving = ref(false)

const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)

const conditionType = ref('and')

interface Condition { field: string; value: any }
const conditions = ref<Condition[]>([
  { field: 'eventId', value: null },
])

const fieldDefs = computed(() => [
  { label: '关联事件', value: 'eventId', type: 'select', options: events.value.map(e => ({ label: `#${e.id} ${e.eventType}`, value: e.id })) },
  { label: '处理人', value: 'handlerEmployeeId', type: 'select', options: employees.value.map(e => ({ label: e.name, value: e.id })) },
  { label: '处理动作', value: 'action', type: 'select', options: [
    { label: '确认', value: 'CONFIRM' },
    { label: '标记误报', value: 'MARK_FALSE' },
    { label: '忽略', value: 'IGNORE' },
  ]},
  { label: '备注', value: 'remark', type: 'input' },
])

function getFieldDef(field: string) { return fieldDefs.value.find(f => f.value === field) }
function addCondition() { conditions.value.push({ field: '', value: null }) }
function removeCondition(index: number) { conditions.value.splice(index, 1) }
function onFieldChange(cond: Condition) { cond.value = null }

const currentUser = JSON.parse(localStorage.getItem('userInfo') || '{}')
const currentEmployeeId = currentUser.employeeId || null
const currentEmployeeName = currentUser.name || '未知用户'

const form = reactive({
  id: undefined as number | undefined,
  eventId: null as number | null,
  handlerEmployeeId: currentEmployeeId as number | null,
  action: '',
  remark: '',
})

const formRules = {
  eventId: [{ required: true, message: '请选择关联事件', trigger: 'change' }],
  action: [{ required: true, message: '请选择处理动作', trigger: 'change' }],
}

async function fetchPage() {
  loading.value = true
  try {
    const params: any = { pageNo: currentPage.value, pageSize: pageSize.value, conditionType: conditionType.value }
    conditions.value.forEach(c => {
      if (c.field && c.value !== '' && c.value !== null && c.value !== undefined) params[c.field] = c.value
    })
    const res = await violationEventHandleApi.page(params)
    list.value = res.records
    total.value = res.total
  } catch (error) { console.error(error) } finally { loading.value = false }
}

async function fetchRelatedData() {
  try {
    const [evtRes, empRes] = await Promise.all([
      violationEventApi.list(),
      employeeApi.list(),
    ])
    events.value = evtRes
    employees.value = empRes
  } catch (error) {
    console.error(error)
  }
}

function handleSearch() { currentPage.value = 1; fetchPage() }
function handleReset() {
  conditions.value = [{ field: 'eventId', value: null }]
  conditionType.value = 'and'; currentPage.value = 1; fetchPage()
}

function resetForm() {
  form.id = undefined
  form.eventId = null
  form.handlerEmployeeId = currentEmployeeId
  form.action = ''
  form.remark = ''
}

function add() {
  isEdit.value = false
  resetForm()
  dialogVisible.value = true
}

function edit(row: ViolationEventHandle) {
  isEdit.value = true
  form.id = row.id
  form.eventId = row.eventId
  form.handlerEmployeeId = row.handlerEmployeeId
  form.action = row.action
  form.remark = row.remark
  dialogVisible.value = true
}

async function save() {
  if (!formRef.value) return
  try { await formRef.value.validate() } catch { return }
  saving.value = true
  try {
    if (isEdit.value && form.id) {
      await violationEventHandleApi.update(form.id, { eventId: form.eventId, handlerEmployeeId: form.handlerEmployeeId, action: form.action, remark: form.remark })
    } else {
      await violationEventHandleApi.create({ eventId: form.eventId, handlerEmployeeId: form.handlerEmployeeId, action: form.action, remark: form.remark })
    }
    ElMessage.success(isEdit.value ? '更新成功' : '创建成功')
    dialogVisible.value = false
    fetchRelatedData()
    fetchPage()
  } catch (error) { console.error(error) } finally { saving.value = false }
}

async function handleDelete(row: ViolationEventHandle) {
  try {
    await ElMessageBox.confirm(
      `确定要删除该处理记录吗？此操作不可恢复`,
      '删除确认',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' }
    )
    await violationEventHandleApi.delete(row.id)
    ElMessage.success('删除成功')
    fetchRelatedData()
    fetchPage()
  } catch (error) {
    if (error !== 'cancel') {
      console.error(error)
    }
  }
}

function getActionType(action: string) {
  const map: Record<string, string> = {
    'CONFIRM': 'success',
    'MARK_FALSE': 'info',
    'IGNORE': 'warning',
  }
  return map[action] || 'info'
}

function getActionText(action: string) {
  const map: Record<string, string> = {
    'CONFIRM': '确认',
    'MARK_FALSE': '标记误报',
    'IGNORE': '忽略',
  }
  return map[action] || action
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
  fetchRelatedData()
  fetchPage()
})
</script>

<template>
  <div class="page-wrap">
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
          <el-select v-model="cond.field" placeholder="选择字段" class="cond-field" @change="onFieldChange(cond)">
            <el-option v-for="f in fieldDefs" :key="f.value" :label="f.label" :value="f.value" />
          </el-select>
          <template v-if="cond.field">
            <el-select v-if="getFieldDef(cond.field)?.type === 'select'" v-model="cond.value" :placeholder="getFieldDef(cond.field)?.label" clearable class="cond-value">
              <el-option v-for="opt in (getFieldDef(cond.field)?.options || [])" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
            <el-input v-else v-model="cond.value" :placeholder="getFieldDef(cond.field)?.label" clearable class="cond-value" />
          </template>
          <el-button v-if="conditions.length > 1" :icon="'Delete'" circle size="small" type="danger" plain @click="removeCondition(idx)" />
        </div>
      </div>
      <div class="condition-actions">
        <el-button size="small" @click="addCondition">+ 添加条件</el-button>
        <el-button type="primary" size="small" @click="handleSearch">查询</el-button>
        <el-button size="small" @click="handleReset">重置</el-button>
      </div>
    </el-card>

    <el-card shadow="never">
      <div class="table-toolbar">
        <span class="table-title">异常处理记录</span>
        <el-button type="primary" @click="add">新增处理记录</el-button>
      </div>
      <el-table :data="list" v-loading="loading" size="small" style="width: 100%" stripe>
        <el-table-column type="index" label="序号" width="60" :index="(i: number) => (currentPage - 1) * pageSize + i + 1" />
        <el-table-column label="关联事件" width="160">
          <template #default="{ row }">
            {{ events.find(e => e.id === row.eventId)?.eventType || `事件#${row.eventId}` }}
          </template>
        </el-table-column>
        <el-table-column label="处理动作" width="120">
          <template #default="{ row }">
            <el-tag size="small" :type="getActionType(row.action)" effect="dark">
              {{ getActionText(row.action) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="处理人" width="100">
          <template #default="{ row }">
            {{ employees.find(e => e.id === row.handlerEmployeeId)?.name || '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="200" show-overflow-tooltip />
        <el-table-column prop="createdAt" label="处理时间" width="170" />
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

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑处理记录' : '新增处理记录'" width="520px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
        <el-form-item label="关联事件" prop="eventId">
          <el-select v-model="form.eventId" placeholder="请选择事件" style="width: 100%">
            <el-option v-for="item in events" :key="item.id" :label="`#${item.id} ${item.eventType}`" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="处理人">
          <el-input :model-value="currentEmployeeName" disabled />
        </el-form-item>
        <el-form-item label="处理动作" prop="action">
          <el-select v-model="form.action" placeholder="请选择处理动作" style="width: 100%">
            <el-option label="确认" value="CONFIRM" />
            <el-option label="标记误报" value="MARK_FALSE" />
            <el-option label="忽略" value="IGNORE" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="3" placeholder="请输入备注" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-wrap { display: flex; flex-direction: column; gap: 14px; }
.search-card :deep(.el-card__body) { padding-bottom: 10px; }
.condition-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.condition-title { font-size: 14px; font-weight: 600; }
.condition-list { display: flex; flex-direction: column; gap: 0; }
.condition-row { display: flex; align-items: center; gap: 8px; padding: 6px 0; border-bottom: 1px dashed var(--app-border, #303030); }
.condition-row:last-child { border-bottom: none; }
.condition-connector { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%; font-size: 12px; font-weight: 600; background: var(--el-color-primary-light-9); color: var(--el-color-primary); flex-shrink: 0; }
.cond-field { width: 140px; flex-shrink: 0; }
.cond-value { width: 180px; flex-shrink: 0; }
.condition-actions { display: flex; align-items: center; gap: 8px; margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--app-border, #303030); }
.table-toolbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.table-title { font-size: 15px; font-weight: 600; }
.pagination-wrap { display: flex; justify-content: flex-end; margin-top: 16px; }
</style>
