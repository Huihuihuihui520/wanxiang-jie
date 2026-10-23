# 调试签名

`debug.keystore` 是固定的 **调试** 签名（Android 标准调试参数：别名 `androiddebugkey`，密码 `android`）。

CI 构建时通过 Gradle 参数 `android.injected.signing.*` 显式使用它，使每次生成的 debug APK 签名一致，可以直接覆盖安装。构建后 CI 会校验 APK 证书的 SHA-256 为 `8177ec6266437f01b62f281d3bc691bd152951c525a9f09d8f30fe6f9bfed1e3`，不一致则失败。

- 这个文件只用于 debug 包，公开无安全影响。
- **正式上架时必须另建发布密钥**，并以 GitHub Secret 保存，绝不能提交到仓库。
