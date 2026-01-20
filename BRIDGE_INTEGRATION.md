# Bridge API Integration

Desktop app-ът е свързан с Python Bridge API.

## Как работи

1. **Desktop App** → изпраща заявки към `http://127.0.0.1:8000/api`
2. **Bridge API** → обработва заявките, управлява debounce, логове
3. **Bridge API** → изпраща scans към external backend (Supabase/Lovable)

## Промени

### Нов service: `bridgeApi.ts`
- `BridgeApiService` - комуникация с Python API
- Методи: `getStatus()`, `getConfig()`, `updateConfig()`, `sendScan()`, `getLogs()`, `healthcheck()`

### Актуализиран: `scanSender.ts`
- Сега използва `BridgeApiService.sendScan()` вместо директно изпращане
- Премахнати са config параметрите (bridge ги управлява)

### Актуализиран: `App.tsx`
- Зарежда конфигурация от Bridge API
- Зарежда логове от Bridge API (auto-refresh на 2 секунди)
- Показва статус на Bridge API (активен/неактивен)
- Премахнато е local debounce (bridge го управлява)

### Актуализиран: `ConfigurationScreen.tsx`
- Запазва конфигурацията в Bridge API
- Тест на връзката използва Bridge healthcheck

## Стартиране

1. **Стартирайте Bridge API:**
   ```bash
   cd bridge
   source venv/bin/activate
   python main.py
   ```

2. **Стартирайте Desktop App:**
   ```bash
   npm run dev
   ```

## Архитектура

```
Desktop App (Electron)
    ↓ HTTP
Bridge API (Python FastAPI)
    ↓ HTTP
External Backend (Supabase/Lovable)
```

## Предимства

- ✅ Централизирано управление на конфигурация
- ✅ Централизирано логиране
- ✅ Debounce управляван от bridge
- ✅ Лесно добавяне на USB/NFC hardware (в bridge)
- ✅ Desktop app е просто UI клиент
