<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { authApi } from '../api/auth'

const router = useRouter()

const isLogin = ref(true)
const loading = ref(false)

const loginForm = reactive({
  username: '',
  password: '',
})

const registerForm = reactive({
  employeeCode: '',
  username: '',
  password: '',
  name: '',
  phone: '',
  departmentId: undefined as number | undefined,
})

async function handleLogin() {
  if (!loginForm.username || !loginForm.password) {
    ElMessage.warning('请输入用户名和密码')
    return
  }

  loading.value = true
  try {
    const res = await authApi.login(loginForm)
    localStorage.setItem('token', res.token)
    localStorage.setItem('userInfo', JSON.stringify(res))
    ElMessage.success('登录成功，正在跳转...')
    setTimeout(() => {
      router.push('/')
    }, 500)
  } catch (error: any) {
    console.error(error)
    const errorMsg = error.response?.data?.message || error.message
    if (errorMsg.includes('用户名或密码错误')) {
      ElMessage.error('用户名或密码错误，请重新输入')
    } else if (errorMsg.includes('员工已被禁用')) {
      ElMessage.error('该账号已被禁用，请联系管理员')
    } else if (errorMsg.includes('网络') || errorMsg.includes('timeout')) {
      ElMessage.error('网络连接失败，请检查网络后重试')
    } else {
      ElMessage.error(errorMsg || '登录失败，请稍后重试')
    }
  } finally {
    loading.value = false
  }
}

async function handleRegister() {
  if (!registerForm.employeeCode || !registerForm.username || !registerForm.password || !registerForm.name) {
    ElMessage.warning('请填写必填项')
    return
  }

  loading.value = true
  try {
    console.log('开始注册...')
    await authApi.register(registerForm)
    console.log('注册成功')
    ElMessage.success('注册成功，正在跳转到登录页面...')
    setTimeout(() => {
      isLogin.value = true
      // Clear the register form
      registerForm.employeeCode = ''
      registerForm.username = ''
      registerForm.password = ''
      registerForm.name = ''
      registerForm.phone = ''
      registerForm.departmentId = undefined
    }, 500)
  } catch (error: any) {
    console.error('注册失败:', error)
    const errorMsg = error.response?.data?.message || error.message
    if (errorMsg.includes('员工编码已存在')) {
      ElMessage.error('员工编码已存在，请使用其他编码')
    } else if (errorMsg.includes('用户名已存在')) {
      ElMessage.error('用户名已被注册，请使用其他用户名')
    } else if (errorMsg.includes('手机号已被注册')) {
      ElMessage.error('手机号已被注册，请使用其他手机号')
    } else if (errorMsg.includes('网络') || errorMsg.includes('timeout')) {
      ElMessage.error('网络连接失败，请检查网络后重试')
    } else {
      ElMessage.error(errorMsg || '注册失败，请稍后重试')
    }
  } finally {
    loading.value = false
  }
}

function toggleMode() {
  isLogin.value = !isLogin.value
}
</script>

<template>
  <div class="login-page">
    <div class="login-container">
      <div class="login-header">
        <div class="logo">AI</div>
        <div class="title">矿山AI安防管理中控平台</div>
      </div>

      <el-card class="login-card" shadow="never">
        <div class="card-header">
          <div class="tabs">
            <div class="tab" :class="{ active: isLogin }" @click="isLogin = true">登录</div>
            <div class="tab" :class="{ active: !isLogin }" @click="isLogin = false">注册</div>
          </div>
        </div>

        <!-- 登录表单 -->
        <el-form v-if="isLogin" label-width="80px" @submit.prevent="handleLogin">
          <el-form-item label="用户名">
            <el-input v-model="loginForm.username" placeholder="请输入用户名" />
          </el-form-item>
          <el-form-item label="密码">
            <el-input v-model="loginForm.password" type="password" placeholder="请输入密码" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" style="width: 100%" @click="handleLogin">
              登录
            </el-button>
          </el-form-item>
        </el-form>

        <!-- 注册表单 -->
        <el-form v-else label-width="100px" @submit.prevent="handleRegister">
          <el-form-item label="员工编码">
            <el-input v-model="registerForm.employeeCode" placeholder="请输入员工编码" />
          </el-form-item>
          <el-form-item label="用户名">
            <el-input v-model="registerForm.username" placeholder="请输入用户名" />
          </el-form-item>
          <el-form-item label="密码">
            <el-input v-model="registerForm.password" type="password" placeholder="请输入密码" />
          </el-form-item>
          <el-form-item label="姓名">
            <el-input v-model="registerForm.name" placeholder="请输入姓名" />
          </el-form-item>
          <el-form-item label="手机号">
            <el-input v-model="registerForm.phone" placeholder="请输入手机号" />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" :loading="loading" style="width: 100%" @click="handleRegister">
              注册
            </el-button>
          </el-form-item>
        </el-form>
      </el-card>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--app-bg);
}

.login-container {
  width: 420px;
}

.login-header {
  text-align: center;
  margin-bottom: 32px;
}

.logo {
  width: 64px;
  height: 64px;
  border-radius: 16px;
  background: linear-gradient(135deg, #1677ff, #22c55e);
  display: grid;
  place-items: center;
  font-weight: 800;
  color: #fff;
  letter-spacing: 0.6px;
  font-size: 24px;
  margin: 0 auto 16px;
}

.title {
  font-size: 20px;
  font-weight: 700;
}

.login-card {
  border-radius: 16px;
}

.card-header {
  margin-bottom: 24px;
}

.tabs {
  display: flex;
  gap: 24px;
  border-bottom: 1px solid var(--app-border);
  padding-bottom: 12px;
}

.tab {
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  opacity: 0.6;
  transition: all 0.2s;
}

.tab.active {
  opacity: 1;
  color: #1677ff;
}
</style>
