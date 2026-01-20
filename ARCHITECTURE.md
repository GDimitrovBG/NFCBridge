# Архитектура на NFC Bridge System

## Текуща архитектура

```
NC001 (USB Device)
    ↓
Electron Desktop App (USB Direct Access)
    ├─ Чете от USB устройството директно
    ├─ Парсира UID от данните
    └─ Изпраща scan към Bridge API
    ↓ HTTP (POST /api/scan)
Bridge API (Python FastAPI)
    ├─ Получава scan
    ├─ Прилага debounce (per UID)
    ├─ Записва log
    └─ Изпраща към external backend
    ↓ HTTP
External Backend (Supabase/Lovable)
    └─ Обработва scan и връща отговор
```

## Компоненти

### 1. Electron Desktop App
- **USB Direct Reader**: Чете директно от NC001 чрез `usb` библиотеката
- **UI**: Показва статус, логове, конфигурация
- **Bridge API Client**: Изпраща scans към Bridge API

### 2. Bridge API (Python)
- **Scan Receiver**: Получава scans чрез HTTP
- **Debounce Manager**: Предотвратява дублирани scans
- **Log Store**: Записва всички scans
- **Scan Forwarder**: Изпраща към external backend

### 3. Защо не pyscard?

**NC001 не е PC/SC съвместимо устройство:**
- `pyscard` работи само с PC/SC съвместими readers
- NC001 използва собствен USB протокол
- USB Direct метод е правилният подход за NC001

## Как да работите

### 1. Стартирайте Bridge API
```bash
cd bridge
source venv/bin/activate
python main.py
```

### 2. Стартирайте Desktop App
```bash
npm run dev
# или с права за USB:
sudo npm run dev
```

### 3. Свържете NC001
- Отидете в "Сканиране" таб
- Изберете "USB Direct" connection type
- Ако NC001 не се открива автоматично:
  - Използвайте ръчно свързване
  - VID: `0xae68`
  - PID: `0x8001`
- Натиснете "Свържи"

### 4. Сканирайте карта
- Когато сканирате карта, scan-ът автоматично:
  1. Отива към Bridge API
  2. Обработва се (debounce, logging)
  3. Изпраща се към external backend
  4. Логовете се обновяват в Desktop App

## API Endpoints

### Bridge API
- `POST /api/scan` - Изпращане на scan
- `GET /api/logs` - Получаване на логове
- `GET /api/config` - Получаване на конфигурация
- `POST /api/config` - Актуализация на конфигурация
- `GET /api/status` - Статус на bridge-а

### NFC Reader (pyscard) - за бъдещи PC/SC readers
- `GET /api/nfc/readers` - Списък с readers
- `POST /api/nfc/start` - Стартиране на четене
- `POST /api/nfc/stop` - Спиране на четене
- `GET /api/nfc/status` - Статус на reader-а

## Предимства на тази архитектура

1. **Разделение на отговорности**
   - Desktop App: USB hardware access
   - Bridge API: Business logic, debounce, logging
   - External Backend: Access control logic

2. **Гъвкавост**
   - Лесно добавяне на нови readers
   - Може да се използва и от други клиенти
   - Bridge API може да работи като standalone service

3. **Надеждност**
   - Debounce управляван централно
   - Логове персистентни
   - Error handling на всички нива

## Следващи стъпки

1. ✅ USB Direct метод работи в Electron
2. ✅ Bridge API получава scans
3. ✅ Логове се записват
4. ⏳ Тестване с реални scans
5. ⏳ Конфигуриране на external backend endpoint
