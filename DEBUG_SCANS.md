# Debug: Физически scans не достигат до Bridge API

## Проблем
Физически scans се правят, но не се виждат в логовете на Bridge API.

## Flow на данните

1. **USB Reader (Electron main process)**
   - Чете от USB устройство
   - Парсира UID
   - Изпраща `nfc-scan` event към renderer

2. **USBReaderStatus (Renderer)**
   - Слуша `nfc-scan` event
   - Извиква `onScanDetected(uid)` callback

3. **ScanInput (Renderer)**
   - Получава scan чрез `onScan` prop
   - Извиква `handleScan(uid)`

4. **App.handleScan (Renderer)**
   - Изпраща scan към Bridge API чрез `ScanSenderService.sendScan(uid)`

5. **Bridge API**
   - Получава scan
   - Обработва debounce
   - Записва log

## Проверки

### 1. USB Reader свързан ли е?
- Проверете в "Сканиране" таб
- Трябва да виждате "Свързано: ..." статус

### 2. USB Reader чете ли данни?
- Проверете конзолата на Electron app-а
- Трябва да виждате: `NFC Scan detected: <UID>`

### 3. Event достига ли до renderer?
- Проверете browser console (DevTools)
- Трябва да виждате: `NFC scan received: <UID>`

### 4. Scan достига ли до Bridge API?
- Проверете network tab в DevTools
- Трябва да виждате POST заявка към `http://127.0.0.1:8000/api/scan`

### 5. Bridge API получава ли scan?
- Проверете Bridge API логове
- Или изпълнете: `curl http://127.0.0.1:8000/api/logs?limit=10`

## Възможни проблеми

1. **USB Reader не е свързан**
   - Решение: Свържете USB reader-а в "Сканиране" таб

2. **USB права липсват**
   - Решение: Стартирайте с `sudo npm run dev`

3. **USB Reader не чете данни**
   - Проверете дали устройството работи
   - Проверете логовете в `~/Library/Application Support/nfc-scan-bridge/logs/`

4. **Event не достига до renderer**
   - Проверете дали `onScanDetected` callback е правилно свързан

5. **Bridge API не е достъпен**
   - Проверете дали Bridge API работи: `curl http://127.0.0.1:8000/`

## Диагностика

Добавете console.log в:
- `main/usb-direct-reader.ts` - когато се чете UID
- `renderer/components/USBReaderStatus.tsx` - когато се получава event
- `renderer/App.tsx` - когато се изпраща към Bridge API
