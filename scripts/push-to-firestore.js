/**
 * scripts/push-to-firestore.js
 *
 * ローカルの GeoJSON (`data/facilities.geojson`) を Firestore の `facilities` コレクションに同期するシンプルなツールです。
 * <注意> 運用では Firestore のセキュリティと重複チェックに注意してください。
 */

const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

const GEOJSON_PATH = path.join(__dirname, '..', 'data', 'facilities.geojson');

async function main() {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error('ERROR: 環境変数 GOOGLE_APPLICATION_CREDENTIALS を設定してください（Service Account JSONのパス）。');
    process.exit(1);
  }

  admin.initializeApp({
    credential: admin.credential.applicationDefault()
  });

  const db = admin.firestore();

  if (!fs.existsSync(GEOJSON_PATH)) {
    console.error(`GeoJSON が見つかりません: ${GEOJSON_PATH}`);
    process.exit(1);
  }

  const content = fs.readFileSync(GEOJSON_PATH, 'utf8');
  const geojson = JSON.parse(content);
  const features = geojson.features || [];

  console.log(`Found ${features.length} features. Uploading...`);
  const batch = db.batch();
  const collection = db.collection('facilities');
  for (const f of features) {
    const id = f.id || undefined;
    const docRef = id ? collection.doc(id) : collection.doc();
    const data = {
      name: f.properties.name,
      address: f.properties.address,
      phone: f.properties.phone,
      fax: f.properties.fax || null,
      email: f.properties.email || null,
      url: f.properties.url || null,
      support: f.properties.support || {},
      note: f.properties.note || null,
      coordinates: f.geometry.coordinates
    };
    batch.set(docRef, data, { merge: true });
  }

  await batch.commit();
  console.log('Upload finished.');
}

if (require.main === module) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { main };
