# 本机开发环境启动指南（Windows）

本文适用于当前 Windows 本机开发环境。数据库和后端仅监听本机；Vite 开发服务器绑定 `0.0.0.0`。数据库密码不会写入仓库。

## 组件与依赖

| 组件 | 当前使用版本/位置 | 默认地址 |
| --- | --- | --- |
| Node.js | 26.13.1 | — |
| pnpm | 12.25.1（由根目录 `package.json` 固定） | — |
| PostgreSQL | 17.12，默认安装在 `%LOCALAPPDATA%\MyLowCodeDev\runtime\postgresql` | `127.0.0.1:5432` |
| JDK | 17.0.21，默认安装在 `%LOCALAPPDATA%\MyLowCodeDev\runtime\jdk-image` | — |
| Maven | 3.9.16，默认安装在 `%LOCALAPPDATA%\MyLowCodeDev\runtime\maven` | — |
| 后端 | Spring Boot 3.3.5 | `http://127.0.0.1:8080` |
| 前端 | Vite | `http://localhost:5173` |

首次使用或依赖清单变化后，在仓库根目录安装前端依赖：

```powershell
pnpm install
```

后端依赖由 Maven 首次构建时下载，需要能访问 Maven Central。项目没有 Maven Wrapper；使用下文的本机 Maven 路径。

## 每次启动

后端和前端分别在各自的 PowerShell 终端运行；使用推荐的后端命令时，不需要单独启动数据库。

### 最简单方式：一条命令启动后端

在仓库根目录打开 PowerShell，执行：

```powershell
pnpm start:backend
```

脚本会自动配置项目使用的 JDK 17 和 Maven，按需启动本机 PostgreSQL，并从当前 Windows 用户的 DPAPI 加密文件读取数据库密码，再运行 Spring Boot。首次运行时 Maven 会下载后端依赖；保持终端运行，按 `Ctrl+C` 停止后端。PostgreSQL 会继续运行，不会停止或删除本机数据库数据。

此命令默认使用 `%LOCALAPPDATA%\MyLowCodeDev` 开发运行时；也会自动识别唯一一个符合目录结构的现有运行时。若有多个运行时或使用自定义路径，请设置 `MY_LOWCODE_DEV_HOME`。脚本不会迁移或重置本机数据库数据。

### 1. 启动 PostgreSQL

使用上面的推荐命令时可跳过本节，脚本会自动检查并启动 PostgreSQL。需要单独启动数据库时，在 PowerShell 中执行：

```powershell
. .\scripts\Get-LocalRuntimeRoot.ps1
$localRoot = Get-LocalRuntimeRoot
$pgBin = Join-Path $localRoot 'runtime\postgresql\pgsql\bin'
$dbData = Join-Path $localRoot 'data\postgres'
$pgCtl = Join-Path $pgBin 'pg_ctl.exe'

& $pgCtl status -D $dbData
if ($LASTEXITCODE -ne 0) {
    & $pgCtl start -D $dbData -o '-h 127.0.0.1 -p 5432' -l (Join-Path $dbData 'postgres.log') -w
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL 启动失败，请检查输出和日志。' }
}
```

默认数据库为 `my_lowcode`，应用用户为 `my_app`。不要删除或重新初始化 `data\postgres`；其中包含本机数据库数据。

### 2. 手动启动后端（可选）

需要手动设置运行环境或 AI 配置时，在仓库根目录打开 PowerShell。数据库密码保存在当前 Windows 用户的 DPAPI 加密文件中；以下命令只在当前进程内解密，不会显示或写入明文：

```powershell
. .\scripts\Get-LocalRuntimeRoot.ps1
$localRoot = Get-LocalRuntimeRoot
$secretFile = Join-Path $localRoot 'secrets\backend-db-password.dpapi.txt'
if (-not (Test-Path $secretFile)) {
    throw '找不到本机加密的数据库密码文件；不要把密码写入仓库，请先恢复数据库账号密码。'
}

$encrypted = (Get-Content -LiteralPath $secretFile -Raw).Trim()
$securePassword = ConvertTo-SecureString -String $encrypted
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $env:DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $securePassword.Dispose()
}

$runtime = Join-Path $localRoot 'runtime'
$env:JAVA_HOME = Join-Path $runtime 'jdk-image\jdk\PFiles64\Microsoft\jdk-17.0.21.103-hotspot'
$mavenBin = Join-Path $runtime 'maven\apache-maven-3.9.16\bin'
if (-not (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) { throw '找不到项目使用的 JDK 17。' }
if (-not (Test-Path (Join-Path $mavenBin 'mvn.cmd'))) { throw '找不到项目使用的 Maven。' }
$env:Path = "$($env:JAVA_HOME)\bin;$mavenBin;$env:Path"
```

数据库密码文件只能由创建它的 Windows 用户解密，不要提交、复制到仓库或发到聊天中。

#### 启用 Qwen AI 功能（可选）

后端可以在未配置 AI Key 时启动，但 AI 相关调用需要在**启动后端的同一个 PowerShell**中配置：

```powershell
$env:AI_BASE_URL = 'https://ws-lrkezqlc9n30ek77.cn-beijing.maas.aliyuncs.com/compatible-mode/v1'
$env:AI_MODEL = 'qwen3.7-plus'
$apiKeySecure = Read-Host '输入 AI_API_KEY' -AsSecureString
$apiKeyPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($apiKeySecure)
try {
    $env:AI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($apiKeyPtr)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($apiKeyPtr)
    $apiKeySecure.Dispose()
}
```

如果服务商、模型或 endpoint 发生变化，只更新对应变量；不要把 API Key 保存到本文件、`application.yml` 或 shell 命令历史中。

完成上面的可选 AI 配置后（不使用 AI 时可跳过），推荐在同一个 PowerShell 窗口执行一键命令：

```powershell
pnpm start:backend
```

如需完全手动启动，则执行：

```powershell
& (Join-Path $mavenBin 'mvn.cmd') -f '.\apps\backend-server\pom.xml' spring-boot:run
```

保持此窗口运行；按 `Ctrl+C` 停止后端。

### 3. 启动前端

在仓库根目录打开第三个 PowerShell：

```powershell
pnpm --filter @my/web-portal dev
```

浏览器打开 `http://localhost:5173`。Vite 将 `/api` 请求代理到 `http://127.0.0.1:8080`，通常不需要额外配置 CORS。若有页面改为绕过 Vite、直接跨域请求后端，需在启动后端前将允许来源设为实际前端 origin，例如：

```powershell
$env:WEB_ORIGIN = 'http://localhost:5174'
```

后端默认允许的 origin 是 `http://localhost:5173`。

## 验证与停止

在任意 PowerShell 中验证后端 API：

```powershell
(Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8080/api/schema/current' -TimeoutSec 5).StatusCode
```

预期结果为 `200`。前端和后端分别在各自终端按 `Ctrl+C` 停止。只有需要关闭数据库时才执行：

```powershell
. .\scripts\Get-LocalRuntimeRoot.ps1
$localRoot = Get-LocalRuntimeRoot
$pgCtl = Join-Path $localRoot 'runtime\postgresql\pgsql\bin\pg_ctl.exe'
$dbData = Join-Path $localRoot 'data\postgres'
& $pgCtl stop -D $dbData -m fast -w
```

## 常见问题

- **`mvn` 无法识别**：不要依赖全局 `PATH`。按后端步骤设置 `JAVA_HOME` 并调用本机的 `mvn.cmd`。
- **`DB_PASSWORD` 占位符未解析或数据库认证失败**：确认使用创建 DPAPI 文件的 Windows 用户，并在同一个后端终端运行解密步骤。
- **AI Schema 提示 AI 未配置**：在启动后端前设置 `AI_BASE_URL` 和 `AI_API_KEY`（以及需要时的 `AI_MODEL`），然后重启后端；修改另一个 PowerShell 的变量不会更新已运行的 Java 进程。
- **连接 `5432` 失败**：先按 PostgreSQL 步骤确认服务已启动。
- **前端页面或 API 无法访问**：本项目 Vite 默认使用 `http://localhost:5173`；若使用其他端口，先确认该端口确实有 Vite 服务监听。
- **前端 API 请求被 CORS 拒绝**：确认 `WEB_ORIGIN` 与 Vite 实际使用的 origin 一致；变更后重启后端。
- **首次 Maven 启动较慢**：Maven 正在下载依赖，等待下载和 Spring Boot 启动完成即可。
