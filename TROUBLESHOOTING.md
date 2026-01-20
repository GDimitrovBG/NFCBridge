# Отстраняване на проблеми

## Бял екран

Ако виждате само бял екран, проверете следното:

### 1. Проверете дали всички процеси са стартирани

```bash
npm run dev
```

Това трябва да стартира:
- TypeScript компилатор за main process (watch mode)
- Vite dev server за renderer
- Electron приложението

### 2. Проверете конзолата

Отворете DevTools (Cmd+Option+I на macOS) и проверете за грешки в конзолата.

### 3. Проверете дали preload файлът е компилиран

```bash
npm run build:main
ls -la dist/main/preload.js
```

Файлът `dist/main/preload.js` трябва да съществува.

### 4. Проверете дали Vite server работи

Отворете в браузър: http://localhost:5173

Ако виждате приложението там, проблемът е в Electron конфигурацията.

### 5. Проверете electronAPI

В конзолата на DevTools проверете:
```javascript
window.electronAPI
```

Това трябва да върне обект с методи. Ако е `undefined`, preload файлът не се зарежда правилно.

### 6. Рестартиране

Понякога помага пълно рестартиране:
```bash
# Спрете всички процеси (Ctrl+C)
# Изтрийте node_modules и dist
rm -rf node_modules dist
# Преинсталирайте
npm install
# Стартирайте отново
npm run dev
```
