#include <WiFi.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <LoRa.h>
#include <Wire.h>
#include <U8g2lib.h>
#include <DHT.h>
#include <MPU6050.h>
#include <mbedtls/md.h>
#include <time.h>

// =====================================================
// WIFI & SECURITY CONFIGURATION
// =====================================================
const char* ssid = "";
const char* password = "";

// Set to your MONJED backend endpoint, e.g. "https://monjed.onrender.com/lora/ingest"
const String cloudUrl = "";

// Per-device identity & 256-bit HMAC-SHA256 secret (provisioned via POST /lora/devices)
const char* DEVICE_ID = "MONJED-NODE-01";
const char* LORA_HMAC_SECRET = "REPLACE_WITH_PROVISIONED_64_HEX_DEVICE_SECRET";
uint32_t packetSeq = 0;
bool mpuConnected = false;

// =====================================================
// OLED SH1106 1.3" 128x64
// =====================================================
U8G2_SH1106_128X64_NONAME_F_HW_I2C oled(
  U8G2_R0,
  U8X8_PIN_NONE
);

// =====================================================
// DHT11
// =====================================================
#define DHT_PIN 25
#define DHT_TYPE DHT11

DHT dht(DHT_PIN, DHT_TYPE);

// =====================================================
// MPU6050
// =====================================================
MPU6050 mpu;

// =====================================================
// LoRa SX1278
// =====================================================
#define LORA_SCK    18
#define LORA_MISO   19
#define LORA_MOSI   23
#define LORA_SS      5
#define LORA_RST     14
#define LORA_DIO0    2
#define LORA_FREQ    433E6

// =====================================================
// JSN-SR04T
// =====================================================
#define TRIG_PIN 12
#define ECHO_PIN 13

// =====================================================
// MQ-2
// =====================================================
#define MQ2_PIN 36

// =====================================================
// Rain Sensor
// =====================================================
#define RAIN_PIN 39
#define RAIN_WARNING 1800
#define RAIN_DANGER  1600

// =====================================================
// 5-Way Flame Sensor
// D1 GPIO34 -> REMOVED
// D2 GPIO35 -> REMOVED
// Only D3, D4, D5
// =====================================================
#define FLAME_D3 26
#define FLAME_D4 27
#define FLAME_D5 15

// =====================================================
// Relays
// =====================================================
#define RELAY_PUMP      4
#define RELAY_VIBRATION 16

// =====================================================
// LEDs & Buzzer
// =====================================================
#define LED_GREEN   32
#define LED_YELLOW  17
#define LED_RED     33
#define BUZZER      33

// =====================================================
// THRESHOLDS
// =====================================================

// Earthquake
#define EARTHQUAKE_LIGHT_G  0.05
#define EARTHQUAKE_STRONG_G 0.07

// Flood
#define FLOOD_WARNING_CM 30
#define FLOOD_DANGER_CM  25

// MQ-2
#define MQ2_WARNING 1800
#define MQ2_DANGER  2800
#define MQ2_EXTREME 3500

// Temperature
#define TEMP_WARNING 34.0
#define TEMP_DANGER  35.0

// =====================================================
// STATES & VARIABLES
// =====================================================
enum EarthquakeLevel {
  EQ_NONE,
  EQ_LIGHT,
  EQ_STRONG
};

EarthquakeLevel earthquakeLevel = EQ_NONE;

float temperature = 25.0;
float humidity = 50.0;

float waterDistance = 50.0;
float lastValidWaterDistance = 50.0;

int rainValue = 4095;
int mq2Value = 0;

float totalG = 1.0;
float dynamicG = 0.0;
float dynamicGFiltered = 0.0;

int flameCount = 0;
String flameDirection = "NONE";

bool floodWarning = false;
bool floodDanger = false;

bool fireWarning = false;
bool fireDanger = false;

bool rainWarning = false;
bool rainDanger = false;

bool simEqActive = false;
bool simPumpActive = false;

unsigned long lastSensorRead = 0;
unsigned long lastDHTRead = 0;
unsigned long lastLoRaSend = 0;
unsigned long lastCloudSync = 0;
unsigned long lastDisplay = 0;
unsigned long lastBuzzer = 0;
unsigned long lastPageChange = 0;

#define SENSOR_INTERVAL 100
#define DHT_INTERVAL    2000
#define CLOUD_SYNC_INTERVAL 3000

bool buzzerState = false;

int displayPage = 0;

#define PAGE_INTERVAL 2000

// =====================================================
// LORA INITIALIZATION
// =====================================================
bool initLoRa() {

  SPI.begin(
    LORA_SCK,
    LORA_MISO,
    LORA_MOSI,
    LORA_SS
  );

  LoRa.setPins(
    LORA_SS,
    LORA_RST,
    LORA_DIO0
  );

  if (!LoRa.begin(LORA_FREQ)) {
    return false;
  }

  LoRa.setSyncWord(0x12);
  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.setTxPower(20);
  LoRa.enableCrc();

  return true;
}

// =====================================================
// EARTHQUAKE
// =====================================================
void readEarthquake() {

  if (simEqActive) {

    dynamicG = 0.10;
    dynamicGFiltered = 0.10;

    earthquakeLevel = EQ_STRONG;

  } else if (!mpuConnected) {
    dynamicG = 0.0;
    dynamicGFiltered = 0.0;
    earthquakeLevel = EQ_NONE;

  } else {

    int16_t ax, ay, az;

    mpu.getAcceleration(
      &ax,
      &ay,
      &az
    );

    float axg = ax / 16384.0;
    float ayg = ay / 16384.0;
    float azg = az / 16384.0;

    totalG =
      sqrt(
        axg * axg +
        ayg * ayg +
        azg * azg
      );

    dynamicG =
      fabs(totalG - 1.0);

    dynamicGFiltered =
      (dynamicGFiltered * 0.8) +
      (dynamicG * 0.2);

    if (
      dynamicGFiltered >=
      EARTHQUAKE_STRONG_G
    ) {

      earthquakeLevel = EQ_STRONG;

    } else if (
      dynamicGFiltered >=
      EARTHQUAKE_LIGHT_G
    ) {

      earthquakeLevel = EQ_LIGHT;

    } else {

      earthquakeLevel = EQ_NONE;
    }
  }
}

// =====================================================
// JSN-SR04T
// =====================================================
float readWaterDistance() {

  digitalWrite(
    TRIG_PIN,
    LOW
  );

  delayMicroseconds(2);

  digitalWrite(
    TRIG_PIN,
    HIGH
  );

  delayMicroseconds(10);

  digitalWrite(
    TRIG_PIN,
    LOW
  );

  long duration =
    pulseIn(
      ECHO_PIN,
      HIGH,
      25000
    );

  if (duration == 0) {
    return lastValidWaterDistance;
  }

  float distance =
    duration * 0.0343 / 2.0;

  if (
    distance >= 2.0 &&
    distance <= 450.0
  ) {

    lastValidWaterDistance =
      distance;

    return distance;
  }

  return lastValidWaterDistance;
}

// =====================================================
// FLOOD
// =====================================================
void readFlood() {

  waterDistance =
    readWaterDistance();

  if (
    waterDistance <=
    FLOOD_DANGER_CM ||
    simPumpActive
  ) {

    floodDanger = true;
    floodWarning = true;

  } else if (
    waterDistance <=
    FLOOD_WARNING_CM
  ) {

    floodDanger = false;
    floodWarning = true;

  } else {

    floodDanger = false;
    floodWarning = false;
  }
}

// =====================================================
// RAIN SENSOR
// =====================================================
void readRain() {

  rainValue = analogRead(RAIN_PIN);

  if (rainValue <= RAIN_DANGER) {

    rainDanger = true;
    rainWarning = true;

  } else if (rainValue <= RAIN_WARNING) {

    rainDanger = false;
    rainWarning = true;

  } else {

    rainDanger = false;
    rainWarning = false;
  }
}

// =====================================================
// FLAME SENSOR
// D1 & D2 REMOVED
// D3 = GPIO26
// D4 = GPIO27
// D5 = GPIO15
//
// HIGH = FLAME DETECTED
// =====================================================
void readFlame() {

  int d3 = digitalRead(FLAME_D3);
  int d4 = digitalRead(FLAME_D4);
  int d5 = digitalRead(FLAME_D5);

  bool f3 = (d3 == HIGH);
  bool f4 = (d4 == HIGH);
  bool f5 = (d5 == HIGH);

  flameCount =
    f3 + f4 + f5;

  if (flameCount == 0) {

    flameDirection = "NONE";

  } else if (flameCount >= 3) {

    flameDirection = "WIDE";

  } else if (f3) {

    flameDirection = "CENTER";

  } else if (f4) {

    flameDirection = "MID-RIGHT";

  } else if (f5) {

    flameDirection = "RIGHT";
  }
}

// =====================================================
// FIRE
// =====================================================
void readFire() {

  mq2Value = analogRead(MQ2_PIN);

  readFlame();

  fireWarning =
    (
      mq2Value >= MQ2_WARNING &&
      mq2Value < MQ2_DANGER
    )
    ||
    (
      temperature >= TEMP_WARNING &&
      temperature < TEMP_DANGER
    );

  fireDanger =
    (
      flameCount > 0
    )
    ||
    (
      mq2Value >= MQ2_DANGER
    )
    ||
    (
      temperature >= TEMP_DANGER
    );
}

// =====================================================
// DHT11
// =====================================================
void readDHT() {

  if (
    millis() - lastDHTRead <
    DHT_INTERVAL
  ) {
    return;
  }

  lastDHTRead = millis();

  float t = dht.readTemperature();
  float h = dht.readHumidity();

  if (!isnan(t)) {
    temperature = t;
  }

  if (!isnan(h)) {
    humidity = h;
  }
}

// =====================================================
// ALL SENSORS
// =====================================================
void readSensors() {

  readEarthquake();

  readFlood();

  readDHT();

  readFire();

  readRain();
}

// =====================================================
// DANGER STATE
// =====================================================
bool dangerState() {

  bool realEqDanger =
    (
      !simEqActive &&
      dynamicGFiltered >=
      EARTHQUAKE_STRONG_G
    );

  bool realFloodDanger =
    (
      !simPumpActive &&
      waterDistance <=
      FLOOD_DANGER_CM
    );

  return
    realEqDanger ||
    realFloodDanger ||
    fireDanger ||
    rainDanger;
}

// =====================================================
// WARNING STATE
// =====================================================
bool warningState() {

  return
    earthquakeLevel == EQ_LIGHT
    ||
    (
      waterDistance <=
      FLOOD_WARNING_CM &&
      waterDistance >
      FLOOD_DANGER_CM
    )
    ||
    fireWarning
    ||
    rainWarning;
}

// =====================================================
// LEDs
// =====================================================
void updateLEDs() {

  if (dangerState()) {

    digitalWrite(LED_GREEN, LOW);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_RED, HIGH);

  } else if (warningState()) {

    digitalWrite(LED_GREEN, LOW);
    digitalWrite(LED_YELLOW, HIGH);
    digitalWrite(LED_RED, LOW);

  } else {

    digitalWrite(LED_GREEN, HIGH);
    digitalWrite(LED_YELLOW, LOW);
    digitalWrite(LED_RED, LOW);
  }
}

// =====================================================
// BUZZER
// =====================================================
void updateBuzzer() {

  if (dangerState()) {

    digitalWrite(BUZZER, HIGH);

    return;
  }

  if (warningState()) {

    if (
      millis() - lastBuzzer >=
      300
    ) {

      lastBuzzer = millis();

      buzzerState = !buzzerState;

      digitalWrite(
        BUZZER,
        buzzerState
      );
    }

    return;
  }

  digitalWrite(BUZZER, LOW);
}

// =====================================================
// CRYPTOGRAPHIC HMAC-SHA256 HELPER (RFC 2104, ESP32 2.x/3.x/4.x)
// =====================================================
void sha256Raw(const unsigned char* data, size_t len, unsigned char out[32]) {
  mbedtls_md_context_t ctx;
  mbedtls_md_init(&ctx);
  mbedtls_md_setup(&ctx, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 0);
  mbedtls_md_starts(&ctx);
  mbedtls_md_update(&ctx, data, len);
  mbedtls_md_finish(&ctx, out);
  mbedtls_md_free(&ctx);
}

String computeHmacSha256Hex(const String& message, const char* secret) {
  unsigned char keyBlock[64];
  memset(keyBlock, 0, sizeof(keyBlock));
  size_t keyLen = strlen(secret);
  if (keyLen > 64) {
    sha256Raw((const unsigned char*)secret, keyLen, keyBlock);
  } else {
    memcpy(keyBlock, secret, keyLen);
  }

  unsigned char ipad[64];
  unsigned char opad[64];
  for (int i = 0; i < 64; i++) {
    ipad[i] = keyBlock[i] ^ 0x36;
    opad[i] = keyBlock[i] ^ 0x5c;
  }

  unsigned char innerHash[32];
  mbedtls_md_context_t ctx;
  mbedtls_md_init(&ctx);
  mbedtls_md_setup(&ctx, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 0);
  mbedtls_md_starts(&ctx);
  mbedtls_md_update(&ctx, ipad, 64);
  mbedtls_md_update(&ctx, (const unsigned char*)message.c_str(), message.length());
  mbedtls_md_finish(&ctx, innerHash);
  mbedtls_md_free(&ctx);

  unsigned char hmacResult[32];
  mbedtls_md_init(&ctx);
  mbedtls_md_setup(&ctx, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 0);
  mbedtls_md_starts(&ctx);
  mbedtls_md_update(&ctx, opad, 64);
  mbedtls_md_update(&ctx, innerHash, 32);
  mbedtls_md_finish(&ctx, hmacResult);
  mbedtls_md_free(&ctx);

  char hexOut[65];
  for (int i = 0; i < 32; i++) {
    sprintf(hexOut + (i * 2), "%02x", hmacResult[i]);
  }
  hexOut[64] = '\0';
  return String(hexOut);
}

// =====================================================
// LORA PACKET (AUTHENTICATED WITH SEQ + HMAC-SHA256)
// =====================================================
String createPacket() {
  packetSeq++;
  String body = "ID=" + String(DEVICE_ID) + ",SEQ=" + String(packetSeq) + ",EQ=";

  if (earthquakeLevel == EQ_STRONG) {
    body += "STRONG";
  } else if (earthquakeLevel == EQ_LIGHT) {
    body += "LIGHT";
  } else {
    body += "NORMAL";
  }

  body += ",WATER=" + String(waterDistance, 1);
  body += ",FIRE=";

  if (fireDanger) {
    body += "DANGER";
  } else if (fireWarning) {
    body += "WARNING";
  } else {
    body += "NORMAL";
  }

  body += ",T=" + String(temperature, 1);
  body += ",H=" + String(humidity, 1);
  body += ",MQ=" + String(mq2Value);
  body += ",RAIN=" + String(rainValue);
  body += ",FLAME=" + String(flameCount);
  body += ",DIR=" + flameDirection;
  body += ",DG=" + String(dynamicGFiltered, 3);

  // Append 16-hex-char (64-bit) truncated HMAC-SHA256 tag for compact LoRa RF integrity
  String mac = computeHmacSha256Hex(body, LORA_HMAC_SECRET).substring(0, 16);
  return body + ",MAC=" + mac;
}

// =====================================================
// SIGNED CLOUD SYNC & RELAY COMMANDS (POST /lora/ingest)
// =====================================================
void sendAndSyncCloud() {
  if (cloudUrl.length() == 0) {
    return;
  }

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(cloudUrl);
    http.addHeader("Content-Type", "application/json");
    http.setTimeout(3000);

    packetSeq++;
    time_t nowEpoch = time(nullptr);
    if (nowEpoch < 1700000000) {
      nowEpoch = 1700000000 + (millis() / 1000);
    }
    String nonce = String(esp_random(), HEX) + String(millis(), HEX);
    while (nonce.length() < 8) {
      nonce += "0";
    }

    String canonical =
      String(DEVICE_ID) + "|" +
      String(packetSeq) + "|" +
      String((unsigned long)nowEpoch) + "|" +
      nonce + "|" +
      String(dynamicGFiltered, 3) + "|" +
      String(waterDistance, 1) + "|" +
      String(rainValue) + "|" +
      String(temperature, 1) + "|" +
      String(humidity, 1) + "|" +
      String(mq2Value) + "|" +
      String(flameCount) + "|" +
      flameDirection;

    String signature = computeHmacSha256Hex(canonical, LORA_HMAC_SECRET);

    String jsonPayload = "{";
    jsonPayload += "\"device_id\":\"" + String(DEVICE_ID) + "\",";
    jsonPayload += "\"seq\":" + String(packetSeq) + ",";
    jsonPayload += "\"timestamp\":" + String((unsigned long)nowEpoch) + ",";
    jsonPayload += "\"nonce\":\"" + nonce + "\",";
    jsonPayload += "\"signature\":\"" + signature + "\",";
    jsonPayload += "\"dynamic_g\":" + String(dynamicGFiltered, 3) + ",";
    jsonPayload += "\"water_distance_cm\":" + String(waterDistance, 1) + ",";
    jsonPayload += "\"rain_adc\":" + String(rainValue) + ",";
    jsonPayload += "\"temperature_c\":" + String(temperature, 1) + ",";
    jsonPayload += "\"humidity_pct\":" + String(humidity, 1) + ",";
    jsonPayload += "\"mq2\":" + String(mq2Value) + ",";
    jsonPayload += "\"flame_count\":" + String(flameCount) + ",";
    jsonPayload += "\"flame_direction\":\"" + flameDirection + "\"";
    jsonPayload += "}";

    int httpResponseCode = http.POST(jsonPayload);

    if (httpResponseCode > 0) {
      String response = http.getString();

      if (response.indexOf("\"pump_simulation\":true") != -1 ||
          response.indexOf("\"pump_simulation\": true") != -1) {
        simPumpActive = true;
        digitalWrite(RELAY_PUMP, HIGH);
      } else if (response.indexOf("\"pump_simulation\":false") != -1 ||
                 response.indexOf("\"pump_simulation\": false") != -1) {
        simPumpActive = false;
        digitalWrite(RELAY_PUMP, LOW);
      }

      if (response.indexOf("\"earthquake_simulation\":true") != -1 ||
          response.indexOf("\"earthquake_simulation\": true") != -1) {
        simEqActive = true;
        digitalWrite(RELAY_VIBRATION, HIGH);
      } else if (response.indexOf("\"earthquake_simulation\":false") != -1 ||
                 response.indexOf("\"earthquake_simulation\": false") != -1) {
        simEqActive = false;
        digitalWrite(RELAY_VIBRATION, LOW);
      }
    }

    http.end();
  } else if (strlen(ssid) > 0) {
    WiFi.reconnect();
  }
}

// =====================================================
// SEND LORA
// =====================================================
void sendLoRa() {

  String packet =
    createPacket();

  LoRa.beginPacket();

  LoRa.print(packet);

  LoRa.endPacket();
}

// =====================================================
// OLED PAGE 0
// =====================================================
void displayPage0() {

  oled.setFont(
    u8g2_font_6x10_tf
  );

  oled.drawStr(
    0,
    10,
    "FIELD MONITOR"
  );

  oled.drawStr(
    0,
    22,
    "SYSTEM STATUS"
  );

  String eq =
    (
      earthquakeLevel ==
      EQ_STRONG
    )
    ? "EQ: STRONG"
    :
    (
      earthquakeLevel ==
      EQ_LIGHT
    )
    ? "EQ: LIGHT"
    :
      "EQ: NORMAL";

  oled.drawStr(
    0,
    34,
    eq.c_str()
  );

  String flood =
    floodDanger
    ? "FLOOD: DANGER"
    :
    floodWarning
    ? "FLOOD: WARNING"
    :
      "FLOOD: NORMAL";

  oled.drawStr(
    0,
    46,
    flood.c_str()
  );

  String fire =
    fireDanger
    ? "FIRE: DANGER"
    :
    fireWarning
    ? "FIRE: WARNING"
    :
      "FIRE: NORMAL";

  oled.drawStr(
    0,
    58,
    fire.c_str()
  );
}

// =====================================================
// OLED PAGE 1
// =====================================================
void displayPage1() {

  oled.setFont(
    u8g2_font_6x10_tf
  );

  oled.drawStr(
    0,
    10,
    "EARTHQUAKE"
  );

  oled.drawStr(
    0,
    23,
    (
      "Dynamic G: " +
      String(
        dynamicGFiltered,
        3
      )
    ).c_str()
  );

  String state =
    (
      earthquakeLevel ==
      EQ_STRONG
    )
    ? "STATUS: STRONG"
    :
    (
      earthquakeLevel ==
      EQ_LIGHT
    )
    ? "STATUS: LIGHT"
    :
      "STATUS: NORMAL";

  oled.drawStr(
    0,
    36,
    state.c_str()
  );

  oled.drawStr(
    0,
    49,
    (
      "Simulation: " +
      String(
        simEqActive
        ? "ON"
        : "OFF"
      )
    ).c_str()
  );

  oled.drawStr(
    0,
    62,
    (
      "Total G: " +
      String(
        totalG,
        2
      )
    ).c_str()
  );
}

// =====================================================
// OLED PAGE 2
// =====================================================
void displayPage2() {

  oled.setFont(
    u8g2_font_6x10_tf
  );

  oled.drawStr(
    0,
    10,
    "FLOOD MONITOR"
  );

  oled.drawStr(
    0,
    23,
    (
      "Water: " +
      String(
        waterDistance,
        1
      ) +
      " cm"
    ).c_str()
  );

  String state =
    floodDanger
    ? "STATUS: DANGER"
    :
    floodWarning
    ? "STATUS: WARNING"
    :
      "STATUS: NORMAL";

  oled.drawStr(
    0,
    36,
    state.c_str()
  );

  oled.drawStr(
    0,
    49,
    (
      "Rain ADC: " +
      String(
        rainValue
      )
    ).c_str()
  );

  oled.drawStr(
    0,
    62,
    (
      "Pump: " +
      String(
        simPumpActive
        ? "ON"
        : "OFF"
      )
    ).c_str()
  );
}

// =====================================================
// OLED PAGE 3
// =====================================================
void displayPage3() {

  oled.setFont(
    u8g2_font_6x10_tf
  );

  oled.drawStr(
    0,
    10,
    "FIRE MONITOR"
  );

  oled.drawStr(
    0,
    22,
    (
      "MQ2: " +
      String(
        mq2Value
      )
    ).c_str()
  );

  oled.drawStr(
    0,
    34,
    (
      "Flame: " +
      String(
        flameCount
      )
    ).c_str()
  );

  oled.drawStr(
    0,
    46,
    (
      "Dir: " +
      flameDirection
    ).c_str()
  );

  oled.drawStr(
    0,
    58,
    (
      "T:" +
      String(
        temperature,
        1
      ) +
      "C H:" +
      String(
        humidity,
        0
      ) +
      "%"
    ).c_str()
  );
}

// =====================================================
// UPDATE DISPLAY
// =====================================================
void updateDisplay() {

  if (
    millis() - lastPageChange >=
    PAGE_INTERVAL
  ) {

    lastPageChange = millis();

    displayPage++;

    if (
      displayPage > 3
    ) {
      displayPage = 0;
    }
  }

  oled.firstPage();

  do {

    if (
      displayPage == 0
    ) {

      displayPage0();

    } else if (
      displayPage == 1
    ) {

      displayPage1();

    } else if (
      displayPage == 2
    ) {

      displayPage2();

    } else {

      displayPage3();
    }

  } while (
    oled.nextPage()
  );
}

// =====================================================
// SETUP
// =====================================================
void setup() {

  Serial.begin(115200);

  delay(500);

  if (strlen(ssid) > 0) {
    WiFi.begin(ssid, password);
    Serial.print("Connecting to WiFi");
    unsigned long wifiStart = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - wifiStart < 8000) {
      delay(250);
      Serial.print(".");
    }
    if (WiFi.status() == WL_CONNECTED) {
      Serial.println("\nWiFi Connected!");
      configTime(0, 0, "pool.ntp.org", "time.nist.gov");
    } else {
      Serial.println("\nWiFi unavailable — continuing in offline LoRa mode.");
    }
  }

  // ===================================================
  // JSN-SR04T
  // ===================================================
  pinMode(
    TRIG_PIN,
    OUTPUT
  );

  pinMode(
    ECHO_PIN,
    INPUT
  );

  digitalWrite(
    TRIG_PIN,
    LOW
  );

  // ===================================================
  // FLAME SENSOR
  // D1 GPIO34 REMOVED
  // D2 GPIO35 REMOVED
  // ===================================================
  pinMode(
    FLAME_D3,
    INPUT_PULLDOWN
  );

  pinMode(
    FLAME_D4,
    INPUT_PULLDOWN
  );

  pinMode(
    FLAME_D5,
    INPUT_PULLDOWN
  );

  // ===================================================
  // RELAYS
  // ===================================================
  pinMode(
    RELAY_PUMP,
    OUTPUT
  );

  pinMode(
    RELAY_VIBRATION,
    OUTPUT
  );

  digitalWrite(
    RELAY_PUMP,
    LOW
  );

  digitalWrite(
    RELAY_VIBRATION,
    LOW
  );

  // ===================================================
  // LEDs
  // ===================================================
  pinMode(
    LED_GREEN,
    OUTPUT
  );

  pinMode(
    LED_YELLOW,
    OUTPUT
  );

  pinMode(
    LED_RED,
    OUTPUT
  );

  digitalWrite(
    LED_GREEN,
    HIGH
  );

  digitalWrite(
    LED_YELLOW,
    LOW
  );

  digitalWrite(
    LED_RED,
    LOW
  );

  // ===================================================
  // BUZZER
  // ===================================================
  pinMode(
    BUZZER,
    OUTPUT
  );

  digitalWrite(
    BUZZER,
    LOW
  );

  // ===================================================
  // I2C
  // ===================================================
  Wire.begin(
    21,
    22
  );

  // ===================================================
  // OLED
  // ===================================================
  oled.begin();

  oled.clearBuffer();

  oled.setFont(
    u8g2_font_6x10_tf
  );

  oled.drawStr(
    0,
    15,
    "DISASTER ALERT"
  );

  oled.drawStr(
    0,
    30,
    "FIELD NODE"
  );

  oled.drawStr(
    0,
    45,
    "ONLINE"
  );

  oled.sendBuffer();

  // ===================================================
  // SENSORS
  // ===================================================
  dht.begin();

  mpu.initialize();
  mpuConnected = mpu.testConnection();
  if (!mpuConnected) {
    Serial.println("[WARN] MPU6050 not detected — seismic alerts paused until connected.");
  }

  if (!initLoRa()) {
    Serial.println("[ERROR] LoRa SX1278 init failed!");
  }

  readSensors();

  updateDisplay();
}

// =====================================================
// LOOP
// =====================================================
void loop() {

  if (
    millis() - lastSensorRead >=
    SENSOR_INTERVAL
  ) {

    lastSensorRead = millis();

    readSensors();
  }

  updateLEDs();

  updateBuzzer();

  // ===================================================
  // LORA
  // ===================================================
  if (
    millis() - lastLoRaSend >=
    250
  ) {

    lastLoRaSend = millis();

    sendLoRa();
  }

  // ===================================================
  // CLOUD
  // ===================================================
  if (
    millis() - lastCloudSync >=
    CLOUD_SYNC_INTERVAL
  ) {

    lastCloudSync = millis();

    sendAndSyncCloud();
  }

  // ===================================================
  // DISPLAY
  // ===================================================
  if (
    millis() - lastDisplay >=
    100
  ) {

    lastDisplay = millis();

    updateDisplay();
  }

  delay(2);
}
