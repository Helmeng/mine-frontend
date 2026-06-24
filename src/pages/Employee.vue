<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { employeeApi, departmentApi } from '../api'
import type { Employee, Department, PageResult } from '../types'

const loading = ref(false)
const list = ref<Employee[]>([])
const departments = ref<Department[]>([])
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
  { field: 'name', value: '' },
])

const fieldDefs = computed(() => [
  { label: '员工编码', value: 'employeeCode', type: 'input' },
  { label: '姓名', value: 'name', type: 'input' },
  { label: '部门', value: 'departmentId', type: 'select', options: departments.value.map(d => ({ label: d.name, value: d.id })) },
  { label: '手机号', value: 'phone', type: 'input' },
  { label: '在职状态', value: 'employmentStatus', type: 'select', options: [
    { label: '在职', value: 1 },
    { label: '离职', value: 0 },
  ]},
])

function getFieldDef(field: string) { return fieldDefs.value.find(f => f.value === field) }
function addCondition() { conditions.value.push({ field: '', value: null }) }
function removeCondition(index: number) { conditions.value.splice(index, 1) }
function onFieldChange(cond: Condition) { cond.value = null }

const form = reactive({
  id: undefined as number | undefined,
  employeeCode: '',
  name: '',
  username: '',
  password: '',
  departmentId: null as number | null,
  phone: '',
  employmentStatus: 1,
})

const formRules = {
  employeeCode: [{ required: true, message: '员工编码不能为空', trigger: 'blur' }],
  name: [{ required: true, message: '姓名不能为空', trigger: 'blur' }],
  username: [{ required: true, message: '用户名不能为空', trigger: 'blur' }],
}

async function fetchPage() {
  loading.value = true
  try {
    const params: any = { pageNo: currentPage.value, pageSize: pageSize.value, conditionType: conditionType.value }
    conditions.value.forEach(c => {
      if (c.field && c.value !== '' && c.value !== null && c.value !== undefined) params[c.field] = c.value
    })
    const res = await employeeApi.page(params)
    list.value = res.records
    total.value = res.total
  } catch (error) { console.error(error) } finally { loading.value = false }
}

async function fetchDepartments() {
  try { departments.value = await departmentApi.list() } catch (error) { console.error(error) }
}

function handleSearch() { currentPage.value = 1; fetchPage() }
function handleReset() {
  conditions.value = [{ field: 'name', value: '' }]
  conditionType.value = 'and'; currentPage.value = 1; fetchPage()
}

function resetForm() {
  form.id = undefined; form.employeeCode = ''; form.name = ''; form.username = ''; form.password = ''; form.departmentId = null; form.phone = ''; form.employmentStatus = 1
}

function add() { isEdit.value = false; resetForm(); dialogVisible.value = true }
function edit(row: Employee) {
  isEdit.value = true; form.id = row.id; form.employeeCode = row.employeeCode; form.name = row.name; form.username = row.username; form.password = ''; form.departmentId = row.departmentId; form.phone = row.phone || ''; form.employmentStatus = row.employmentStatus; dialogVisible.value = true
}

async function save() {
  if (!formRef.value) return
  try { await formRef.value.validate() } catch { return }
  saving.value = true
  try {
    if (isEdit.value && form.id) {
      const data: any = { employeeCode: form.employeeCode, name: form.name, username: form.username, departmentId: form.departmentId, phone: form.phone || null, employmentStatus: form.employmentStatus }
      if (form.password) data.password = form.password
      await employeeApi.update(form.id, data); ElMessage.success('更新成功')
    } else {
      if (!form.password) { ElMessage.warning('请输入密码'); saving.value = false; return }
      await employeeApi.create({ employeeCode: form.employeeCode, name: form.name, username: form.username, password: form.password, departmentId: form.departmentId, phone: form.phone || null, employmentStatus: form.employmentStatus })
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false; fetchDepartments(); fetchPage()
  } catch (error) { console.error(error) } finally { saving.value = false }
}

async function handleDelete(row: Employee) {
  try {
    await ElMessageBox.confirm(`确定要删除员工「${row.name}」吗？此操作不可恢复`, '删除确认', { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' })
    await employeeApi.delete(row.id); ElMessage.success('删除成功'); fetchDepartments(); fetchPage()
  } catch (error) { if (error !== 'cancel') console.error(error) }
}

function getStatusText(s: number) { return s === 1 ? '在职' : '离职' }
function getStatusType(s: number) { return s === 1 ? 'success' : 'danger' }
function handlePageChange(page: number) { currentPage.value = page; fetchPage() }
function handleSizeChange(size: number) { pageSize.value = size; currentPage.value = 1; fetchPage() }

onMounted(() => { fetchDepartments(); fetchPage() })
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
        <span class="table-title">员工列表</span>
        <el-button type="primary" @click="add">新增员工</el-button>
      </div>
      <el-table :data="list" v-loading="loading" size="small" style="width: 100%" stripe>
        <el-table-column type="index" label="序号" width="60" :index="(i: number) => (currentPage - 1) * pageSize + i + 1" />
        <el-table-column prop="employeeCode" label="员工编码" width="120" />
        <el-table-column prop="name" label="姓名" width="100" />
        <el-table-column prop="username" label="用户名" width="120" />
        <el-table-column label="部门" width="140">
          <template #default="{ row }">{{ departments.find(d => d.id === row.departmentId)?.name || '-' }}</template>
        </el-table-column>
        <el-table-column prop="phone" label="手机号" width="130" />
        <el-table-column label="状态" width="80">
          <template #default="{ row }"><el-tag size="small" :type="getStatusType(row.employmentStatus)" effect="dark">{{ getStatusText(row.employmentStatus) }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="170" />
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="edit(row)">编辑</el-button>
            <el-button link type="danger" size="small" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-wrap">
        <el-pagination v-model:current-page="currentPage" v-model:page-size="pageSize" :page-sizes="[10, 20, 50, 100]" :total="total" layout="total, sizes, prev, pager, next, jumper" @current-change="handlePageChange" @size-change="handleSizeChange" />
      </div>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑员工' : '新增员工'" width="520px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="formRules" label-width="100px">
        <el-form-item label="员工编码" prop="employeeCode"><el-input v-model="form.employeeCode" placeholder="请输入员工编码" /></el-form-item>
        <el-form-item label="姓名" prop="name"><el-input v-model="form.name" placeholder="请输入姓名" /></el-form-item>
        <el-form-item label="用户名" prop="username"><el-input v-model="form.username" placeholder="请输入用户名" /></el-form-item>
        <el-form-item label="密码"><el-input v-model="form.password" type="password" :placeholder="isEdit ? '不修改请留空' : '请输入密码'" /></el-form-item>
        <el-form-item label="部门"><el-select v-model="form.departmentId" placeholder="请选择部门" clearable style="width: 100%"><el-option v-for="item in departments" :key="item.id" :label="item.name" :value="item.id" /></el-select></el-form-item>
        <el-form-item label="手机号"><el-input v-model="form.phone" placeholder="请输入手机号" /></el-form-item>
        <el-form-item label="状态"><el-radio-group v-model="form.employmentStatus"><el-radio :label="1">在职</el-radio><el-radio :label="0">离职</el-radio></el-radio-group></el-form-item>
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
