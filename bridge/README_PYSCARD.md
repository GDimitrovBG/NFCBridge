# NFC Reader с pyscard

## Инсталация

1. Инсталирайте swig (зависимост на pyscard):
```bash
brew install swig
```

2. Инсталирайте pyscard:
```bash
cd bridge
source venv/bin/activate
pip install pyscard
```

## Използване

### API Endpoints

1. **Списък с readers:**
```bash
curl http://127.0.0.1:8000/api/nfc/readers
```

2. **Стартиране на четене:**
```bash
curl -X POST http://127.0.0.1:8000/api/nfc/start
# или с конкретен reader:
curl -X POST http://127.0.0.1:8000/api/nfc/start -H "Content-Type: application/json" -d '{"reader_name": "ACS ACR122U PICC Interface 00 00"}'
```

3. **Спиране на четене:**
```bash
curl -X POST http://127.0.0.1:8000/api/nfc/stop
```

4. **Статус:**
```bash
curl http://127.0.0.1:8000/api/nfc/status
```

## Как работи

1. Bridge API стартира NFC reader-а
2. Reader-ът чете карти в background thread
3. Когато се засече карта, автоматично се изпраща към Bridge API
4. Bridge API обработва scan-а (debounce, forwarding)
5. Логовете се записват автоматично

## Предимства

- ✅ Не изисква специални права (като libusb)
- ✅ Работи на високо ниво
- ✅ Поддържа различни типове карти
- ✅ Лесно за използване
- ✅ Интегрирано в Bridge API

## Desktop App

Desktop app-ът може да управлява NFC reader-а чрез Bridge API endpoints.
