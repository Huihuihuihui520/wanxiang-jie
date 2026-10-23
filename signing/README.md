# 调试签名

`debug.keystore` 是固定的 **调试** 签名（Android 标准调试参数：别名 `androiddebugkey`，密码 `android`）。

CI 在构建 APK 前会把它复制到 `~/.android/debug.keystore`，使每次生成的 debug APK 签名一致，可以直接覆盖安装。

- 这个文件只用于 debug 包，公开无安全影响。
- **正式上架时必须另建发布密钥**，并以 GitHub Secret 保存，绝不能提交到仓库。
