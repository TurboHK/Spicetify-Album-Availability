# Album Availability

View album availability by region, a world map, the label and UPC in Spotify.  

![Album panel with sample data / 專輯面板示意圖 / 专辑面板示意图](preview.png)

## English

Reload Spotify. Scroll below an album’s tracks or right-click an album and choose **Album Availability** next to the globe. Hover over the map or a region code to see its name.

The interface follows Spotify by default. Choose a language next to **Refresh** to save your preference on this device. Select **Follow Spotify** to switch back. Unsupported languages default to English.

The map is bundled locally. Results are cached in memory for 30 minutes. When desktop data omits the region list or returns an empty one, the extension checks the public Spotify album page directly. If that fails, it can retry via Spicetify’s default proxy at `cors-proxy.spicetify.app`. The proxy receives the public album URL (including its ID) and standard connection information. Proxy requests omit account tokens, cookies and the referrer. To disable this fallback, set `allowSpicetifyProxy` to `false`.

## 繁體中文

重新載入 Spotify 後，在專輯曲目下方查看面板，或右鍵點選專輯，選擇地球圖示旁的「專輯上架地區」。將游標移到地圖或代碼上，可查看地區名稱。

面板預設跟隨 Spotify 語言。點選「重新整理」旁的語言選單即可切換，程式會在此裝置記住選擇。選「跟隨 Spotify」可恢復自動切換。

地圖已內建，結果在記憶體中快取 30 分鐘。桌面版的地區清單缺失或為空時，擴充套件會直接核對 Spotify 公開專輯頁。僅在讀取失敗時使用 Spicetify 預設代理。代理會收到公開專輯網址（含 ID）和一般連線資訊，請求不含登入權杖、Cookie 或來源頁網址。將腳本中的 `allowSpicetifyProxy` 設為 `false` 可停用代理。

## 简体中文

重新加载 Spotify 后，在专辑曲目下方查看面板，或右键点击专辑，选择地球图标旁的“专辑上架地区”。将鼠标移到地图或代码上，可查看地区名称。

面板默认跟随 Spotify 语言。点击“刷新”旁的语言菜单即可切换，程序会在此设备上记住选择。选择“跟随 Spotify”可恢复自动切换。

地图已内置，结果在内存中缓存 30 分钟。桌面版的地区列表缺失或为空时，扩展会直接核对 Spotify 公开专辑页。仅在读取失败时使用 Spicetify 默认代理。代理会收到公开专辑链接（含 ID）和常规连接信息，请求不含登录令牌、Cookie 或来源页网址。将脚本中的 `allowSpicetifyProxy` 设为 `false` 可停用代理。

## Credits

- Adapted from [Spotify Album Availability](https://github.com/pawllo01/spotify-album-availability) by pawllo01.
- Album data from [Spotify](https://open.spotify.com/). Map boundaries from [Natural Earth](https://www.naturalearthdata.com/).
