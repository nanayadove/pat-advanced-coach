const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("patCoach", {
  bootstrap: () => ipcRenderer.invoke("pat:bootstrap"),
  getProblem: (pid) => ipcRenderer.invoke("pat:getProblem", pid),
  updateProgress: (payload) => ipcRenderer.invoke("pat:updateProgress", payload),
  confirmTemplate: () => ipcRenderer.invoke("pat:confirmTemplate"),
  completeMission: (payload) => ipcRenderer.invoke("pat:completeMission", payload),
  submitDiagnostic: (answers) => ipcRenderer.invoke("pat:submitDiagnostic", answers),
  runPython: (payload) => ipcRenderer.invoke("pat:runPython", payload),
  lookupWord: (query) => ipcRenderer.invoke("pat:lookupWord", query),
  searchDictionary: (query, mode) =>
    ipcRenderer.invoke("pat:searchDictionary", query, mode),
  synthesizeSpeech: (payload) =>
    ipcRenderer.invoke("pat:synthesizeSpeech", payload),
  getCacheStats: () => ipcRenderer.invoke("pat:getCacheStats"),
  clearCacheNow: () => ipcRenderer.invoke("pat:clearCacheNow"),
  toggleHud: () => ipcRenderer.invoke("pat:toggleHud"),
  openExternal: (url) => ipcRenderer.invoke("pat:openExternal", url),
});
