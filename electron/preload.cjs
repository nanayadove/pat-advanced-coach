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
  getHudStatus: () => ipcRenderer.invoke("pat:getHudStatus"),
  pushPetState: (state) => ipcRenderer.invoke("pat:pushPetState", state),
  getPetState: () => ipcRenderer.invoke("pat:getPetState"),
  sendPetCommand: (cmd) => ipcRenderer.invoke("pat:sendPetCommand", cmd),
  setHudIgnoreMouse: (ignore) => ipcRenderer.send("pat:setHudIgnoreMouse", ignore),
  moveHudBy: (dx, dy) => ipcRenderer.send("pat:moveHudBy", { dx, dy }),
  onPetStateChanged: (cb) => {
    const handler = (_e, state) => cb(state);
    ipcRenderer.on("pat:petStateChanged", handler);
    return () => ipcRenderer.removeListener("pat:petStateChanged", handler);
  },
  onPetCommand: (cb) => {
    const handler = (_e, cmd) => cb(cmd);
    ipcRenderer.on("pat:petCommand", handler);
    return () => ipcRenderer.removeListener("pat:petCommand", handler);
  },
  onHudStatusChanged: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on("pat:hudStatusChanged", handler);
    return () => ipcRenderer.removeListener("pat:hudStatusChanged", handler);
  },
  openExternal: (url) => ipcRenderer.invoke("pat:openExternal", url),
});
