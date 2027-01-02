const { proto, initAuthCreds, BufferJSON } = require("@whiskeysockets/baileys");

/**
 * MongoDB-backed Baileys Auth State so WhatsApp session survives cloud restarts/redeploys
 * without ever needing to re-scan the QR code.
 */
async function useMongoDBAuthState(collection, sessionKey = "jiapixel-main") {
  const writeData = async (data, key) => {
    const serialized = JSON.stringify(data, BufferJSON.replacer);
    await collection.updateOne(
      { _id: `${sessionKey}:${key}` },
      { $set: { value: serialized, updatedAt: new Date() } },
      { upsert: true }
    );
  };

  const readData = async (key) => {
    const doc = await collection.findOne({ _id: `${sessionKey}:${key}` });
    if (!doc?.value) return null;
    try {
      return JSON.parse(doc.value, BufferJSON.reviver);
    } catch {
      return null;
    }
  };

  const removeData = async (key) => {
    await collection.deleteOne({ _id: `${sessionKey}:${key}` });
  };

  const creds = (await readData("creds")) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          await Promise.all(
            ids.map(async (id) => {
              let value = await readData(`${type}-${id}`);
              if (type === "app-state-sync-key" && value) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value);
              }
              data[id] = value;
            })
          );
          return data;
        },
        set: async (data) => {
          const tasks = [];
          for (const category in data) {
            for (const id in data[category]) {
              const value = data[category][id];
              const key = `${category}-${id}`;
              tasks.push(value ? writeData(value, key) : removeData(key));
            }
          }
          await Promise.all(tasks);
        },
      },
    },
    saveCreds: async () => {
      await writeData(creds, "creds");
    },
    clearSession: async () => {
      await collection.deleteMany({ _id: { $regex: `^${sessionKey}:` } });
    },
  };
}

module.exports = { useMongoDBAuthState };
