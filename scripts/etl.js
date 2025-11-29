const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');

/**
 * ETLスクリプト: CSVデータをGeoJSONに変換
 */

const DATA_DIR = path.join(__dirname, '..', 'data');
const MAIN_CSV = path.join(DATA_DIR, 'kokyoshisetsuichiran_2021.csv');
const SUPPORT_CSV = path.join(DATA_DIR, 'support_info.csv');
const OUTPUT_GEOJSON = path.join(DATA_DIR, 'facilities.geojson');

/**
 * CSVファイルを読み込む
 */
function readCSV(filePath) {
  if (!fs.existsSync(filePath)) {
    console.warn(`警告: ${filePath} が見つかりません。サンプルデータを使用します。`);
    return [];
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const records = parse(content, {
    columns: (header) => header.map((col) => (col || '').trim()),
    skip_empty_lines: true,
    encoding: 'utf-8',
    bom: true
  });

  // 文字列値をトリム
  return records.map((record) => {
    const normalized = {};
    Object.entries(record).forEach(([key, value]) => {
      if (typeof value === 'string') {
        normalized[key] = value.trim();
      } else {
        normalized[key] = value;
      }
    });
    return normalized;
  });
}

/**
 * 文字列の正規化
 */
function normalizeString(value) {
  if (typeof value !== 'string') return '';
  return value.trim();
}

/**
 * 施設名の正規化
 */
function normalizeFacilityName(name) {
  return normalizeString(name);
}

/**
 * ブール値のパース
 */
function parseBoolean(value) {
  if (typeof value === 'boolean') return value;
  if (value == null) return false;

  const normalized = String(value).trim().toLowerCase();
  return ['true', '1', 'yes', 'y', 'on', '有', 'あり'].includes(normalized);
}

/**
 * 住所から座標を取得（簡易版：実際のジオコーディングAPIを使用する場合はここを変更）
 */
function geocodeAddress(address) {
  // 実際の実装では、ジオコーディングAPI（例：Nominatim、Google Geocoding API）を使用
  // ここではサンプルとしてnullを返す
  console.warn(`ジオコーディングが必要: ${address}`);
  return null;
}

/**
 * メインデータとサブデータを結合
 */
function mergeData(mainData, supportData) {
  const supportMap = new Map();
  
  // サブデータをマップ化（施設名をキーに）
  supportData.forEach(record => {
    const key = normalizeFacilityName(record['施設名称'] || record['name'] || record['facility_name']);
    if (key) {
      supportMap.set(key, record);
    }
  });
  
  // メインデータにサブデータを結合
  return mainData.map((record, index) => {
    const facilityNameRaw = record['施設名称'] || record['name'] || record['facility_name'];
    const facilityName = normalizeFacilityName(facilityNameRaw);
    const support = supportMap.get(facilityName) || {};
    
    return {
      id: `facility_${String(index + 1).padStart(3, '0')}`,
      name: facilityName || normalizeString(record['名称']) || '名称不明',
      address: normalizeString(record['所在地'] || record['address'] || record['住所'] || ''),
      phone: normalizeString(record['電話番号'] || record['phone'] || record['tel'] || ''),
      lat: parseFloat(record['緯度'] || record['latitude'] || record['lat'] || ''),
      lon: parseFloat(record['経度'] || record['longitude'] || record['lng'] || record['lon'] || ''),
      support: {
        has_sign_language: parseBoolean(support['手話対応'] || support['has_sign_language'] || support['手話']),
        has_written_comm: parseBoolean(support['筆談対応'] || support['has_written_comm'] || support['筆談']),
        has_hearing_loop: parseBoolean(support['聴覚ループ'] || support['has_hearing_loop'] || support['ループ']),
        has_facsimile: !!(support['FAX番号'] || support['fax'] || support['FAX']),
        has_email: !!(support['Email'] || support['email'] || support['メール']),
        has_web_inquiry: parseBoolean(support['Web問い合わせ'] || support['has_web_inquiry'])
      },
      fax: normalizeString(support['FAX番号'] || support['fax'] || support['FAX']) || null,
      email: normalizeString(support['Email'] || support['email'] || support['メール']) || null,
      url: normalizeString(support['URL'] || support['url'] || support['ウェブサイト']) || null,
      note: normalizeString(support['備考'] || support['note'] || support['メモ']) || null
    };
  });
}

/**
 * GeoJSON形式に変換
 */
function convertToGeoJSON(mergedData) {
  const features = mergedData
    .filter(item => {
      // 座標が有効なもののみ
      return !isNaN(item.lat) && !isNaN(item.lon) && item.lat !== 0 && item.lon !== 0;
    })
    .map(item => {
      // 座標が欠損している場合はジオコーディングを試行
      let lat = item.lat;
      let lon = item.lon;
      
      if (isNaN(lat) || isNaN(lon) || lat === 0 || lon === 0) {
        const geocoded = geocodeAddress(item.address);
        if (geocoded) {
          lat = geocoded.lat;
          lon = geocoded.lon;
        } else {
          return null; // 座標が取得できない場合はスキップ
        }
      }
      
      return {
        type: 'Feature',
        id: item.id,
        geometry: {
          type: 'Point',
          coordinates: [lon, lat] // GeoJSONは [経度, 緯度] の順序
        },
        properties: {
          name: item.name,
          address: item.address,
          phone: item.phone,
          fax: item.fax,
          email: item.email,
          url: item.url,
          support: item.support,
          note: item.note
        }
      };
    })
    .filter(feature => feature !== null);
  
  return {
    type: 'FeatureCollection',
    features: features
  };
}

/**
 * メイン処理
 */
function main() {
  console.log('ETL処理を開始します...');
  
  // データディレクトリの作成
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  
  // CSVファイルの読み込み
  console.log('メインデータを読み込んでいます...');
  const mainData = readCSV(MAIN_CSV);
  console.log(`${mainData.length}件のメインデータを読み込みました。`);
  
  console.log('サブデータを読み込んでいます...');
  const supportData = readCSV(SUPPORT_CSV);
  console.log(`${supportData.length}件のサブデータを読み込みました。`);
  
  // データの結合
  console.log('データを結合しています...');
  const mergedData = mergeData(mainData, supportData);
  
  // GeoJSONへの変換
  console.log('GeoJSONに変換しています...');
  const geoJSON = convertToGeoJSON(mergedData);
  console.log(`${geoJSON.features.length}件の施設データをGeoJSONに変換しました。`);
  
  // ファイル出力
  fs.writeFileSync(OUTPUT_GEOJSON, JSON.stringify(geoJSON, null, 2), 'utf-8');
  console.log(`✓ ${OUTPUT_GEOJSON} を生成しました。`);
  
  console.log('ETL処理が完了しました。');
}

// スクリプト実行
if (require.main === module) {
  main();
}

module.exports = { main, mergeData, convertToGeoJSON };

