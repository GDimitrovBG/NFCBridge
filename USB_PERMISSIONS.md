# USB Permissions на macOS

## Проблем: LIBUSB_ERROR_ACCESS

Ако виждате грешка `LIBUSB_ERROR_ACCESS` в логовете, това означава, че приложението няма права за достъп до USB устройството.

## Решения

### Вариант 1: Code Signing с Entitlements (За Production)

1. Приложението трябва да бъде code-signed с правилните entitlements
2. Файлът `build/entitlements.mac.plist` вече е създаден
3. При build с `electron-builder`, entitlements-ите се прилагат автоматично

### Вариант 2: Development Mode (За тестване)

В development режим, можете да опитате:

1. **Използвайте sudo** (не препоръчително, но работи за тестване):
   ```bash
   sudo npm run dev
   ```

2. **Или стартирайте Electron с права**:
   ```bash
   sudo electron .
   ```

### Вариант 3: System Preferences

1. Отворете **System Preferences** > **Security & Privacy** > **Privacy**
2. Проверете следните секции:
   - **Full Disk Access** - добавете Terminal/Electron
   - **Input Monitoring** - добавете Terminal/Electron (за HID устройства)

### Вариант 4: Използвайте друг метод

Ако USB Direct не работи поради права, опитайте:
- **HID режим** - ако устройството поддържа HID
- **Serial Port режим** - ако устройството се монтира като serial port

## Проверка

След като приложите права, проверете логовете:
- Трябва да виждате `✓ Interface X claimed successfully`
- Ако все още виждате `LIBUSB_ERROR_ACCESS`, правата не са приложени правилно

## Забележка

На macOS, за production приложения, **задължително** трябва code signing с правилните entitlements. Без това, приложението няма да може да достъпва USB устройства.
