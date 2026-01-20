# Troubleshooting pyscard на macOS

## Проблем: "No NFC readers found"

Ако виждате `{"readers": [], "available": true}`, това означава, че `pyscard` работи, но не намира readers.

## Решения

### 1. Проверете дали устройството е свързано

```bash
system_profiler SPUSBDataType | grep -i "nfc\|card\|reader"
```

### 2. Инсталирайте PC/SC daemon (ако не е инсталиран)

На macOS, PC/SC daemon обикновено е вградено, но може да не работи. Проверете:

```bash
# Проверете дали pcscd работи
ps aux | grep pcscd

# Ако не работи, стартирайте го
sudo launchctl load /System/Library/LaunchDaemons/com.apple.pcscd.plist
```

### 3. Проверете дали драйверите са инсталирани

Много NFC readers изискват специфични драйвери:
- **ACS ACR122U**: Обикновено работи без допълнителни драйвери
- **ACR1252U**: Изисква драйвери от производителя
- **PN532**: Може да изисква специфични драйвери

### 4. Проверете System Preferences

1. Отворете **System Preferences** > **Security & Privacy** > **Privacy**
2. Проверете дали има опции за **Smart Card** или **NFC**
3. Добавете приложението, ако е необходимо

### 5. Тествайте с pyscard директно

```python
from smartcard.System import readers

r = readers()
print(f"Found {len(r)} readers")
for reader in r:
    print(f"  - {reader}")
```

### 6. Алтернатива: Използвайте USB Direct метод

Ако `pyscard` не работи, можете да използвате USB Direct метод чрез Electron app-а, който вече е имплементиран.

## За NC001 устройство

NC001 може да не се поддържа от PC/SC стандарта. В този случай:

1. Използвайте USB Direct метод в Electron app-а
2. Или проверете дали има специфични драйвери за NC001

## Проверка

```bash
# Проверете дали pcscd работи
ps aux | grep pcscd

# Проверете дали има readers
python3 -c "from smartcard.System import readers; print(readers())"
```
