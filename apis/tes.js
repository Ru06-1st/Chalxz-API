export default async function handler(req, res) {
  return res.status(200).json({
    success: true,
    creator: "Chalxz",
    message: "API berhasil dijalankan",
    timestamp: Date.now(),
    user: {
      name: "Guest",
      premium: false
    }
  });
}