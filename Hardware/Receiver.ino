#include <SPI.h>
#include <LoRa.h>
#include <Wire.h>
#include <U8g2lib.h>
#include <mbedtls/md.h>

// =====================================================
// LORA PACKET AUTHENTICATION & ANTI-REPLAY CONFIG
// =====================================================
const char* EXPECTED_DEVICE_ID = "MONJED-NODE-01";
const char* LORA_HMAC_SECRET = "REPLACE_WITH_PROVISIONED_64_HEX_DEVICE_SECRET";
#define MAX_LORA_PACKET_BYTES 240
uint32_t lastValidSeq = 0;
uint32_t rejectedPackets = 0;
bool loraLinkActive = false;

// =====================================================
// OLED SH1106 1.3" 128x64
// =====================================================
U8G2_SH1106_128X64_NONAME_F_HW_I2C oled(
  U8G2_R0,
  U8X8_PIN_NONE
);

// =====================================================
// LoRa SX1278
// =====================================================
#define LORA_SCK    18
#define LORA_MISO   19
#define LORA_MOSI   23
#define LORA_SS      5
#define LORA_RST    14
#define LORA_DIO0    2
#define LORA_FREQ   433E6

// =====================================================
// LEDs (حسب التوصيلة الثابتة لديك)
// =====================================================
#define LED_GREEN   32
#define LED_YELLOW  17
#define LED_RED     33

// =====================================================
// Buzzers
// =====================================================
#define BUZZER_1 25
#define BUZZER_2 26

// =====================================================
// THRESHOLDS (ALIGNED WITH TRANSMITTER)
// =====================================================
#define FLOOD_WARNING_CM 30.0
#define FLOOD_DANGER_CM  25.0

#define RAIN_WARNING 1800
#define RAIN_DANGER  1600

// =====================================================
// RECEIVED DATA
// =====================================================
String eqStatus = "NORMAL";

float waterDistance = 50.0;
float temperature = 25.0;
float humidity = 50.0;
float dynamicG = 0.0;

int mq2Value = 0;
int rainValue = 4095;
int flameCount = 0;

String flameDirection = "NONE";
String fireStatus = "NORMAL";

unsigned long lastDisplay = 0;
unsigned long lastBuzzer = 0;
unsigned long lastPacketTime = 0; // لحل مشكلة التعليق وانقطاع الإشارة

#define PACKET_TIMEOUT 3000 // إذا انقطعت الحزم لمدة 3 ثوانٍ يرجع طبيعي

bool buzzerState = false;

int displayPage = 0;
unsigned long lastPageChange = 0;

#define PAGE_INTERVAL 2000

// =====================================================
// LORA INITIALIZATION
// =====================================================
bool initLoRa() {
  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);
  if (!LoRa.begin(LORA_FREQ)) return false;
  LoRa.setSyncWord(0x12);
  LoRa.setSpreadingFactor(7);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.enableCrc();
  return true;
}

String getValue(String packet, String key) {
  String startKey = key + "=";
  int start = -1;
  if (packet.startsWith(startKey)) {
    start = startKey.length();
  } else {
    String commaKey = "," + key + "=";
    int idx = packet.indexOf(commaKey);
    if (idx == -1) return "";
    start = idx + commaKey.length();
  }
  int end = packet.indexOf(",", start);
  if (end == -1) end = packet.length();
  return packet.substring(start, end);
}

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

bool constantTimeEquals(const String& a, const String& b) {
  if (a.length() != b.length()) return false;
  uint8_t diff = 0;
  for (size_t i = 0; i < a.length(); i++) {
    diff |= (uint8_t)(a[i] ^ b[i]);
  }
  return diff == 0;
}

bool verifyPacketAuth(const String& packet) {
  int macIdx = packet.indexOf(",MAC=");
  if (macIdx == -1) {
    Serial.println("[SECURITY] Rejected packet: missing ,MAC= (flash latest Transmitter.ino)");
    return false;
  }

  String body = packet.substring(0, macIdx);
  String receivedMac = packet.substring(macIdx + 5);
  receivedMac.trim();
  receivedMac.toLowerCase();

  String expectedMac = computeHmacSha256Hex(body, LORA_HMAC_SECRET).substring(0, 16);
  if (!constantTimeEquals(expectedMac, receivedMac)) {
    Serial.println("[SECURITY] Rejected packet: invalid HMAC-SHA256 (check LORA_HMAC_SECRET match)");
    return false;
  }

  String devId = getValue(body, "ID");
  if (devId != String(EXPECTED_DEVICE_ID)) {
    Serial.println("[SECURITY] Rejected packet: unexpected DEVICE_ID=" + devId);
    return false;
  }

  String seqStr = getValue(body, "SEQ");
  if (seqStr.length() == 0) return false;
  uint32_t seq = (uint32_t)seqStr.toInt();
  if (seq == 0) return false;

  // Reject replayed/out-of-order packets while link is active.
  // If link timed out (!loraLinkActive), allow clean resync after valid HMAC-SHA256 + DEVICE_ID verification.
  if (loraLinkActive && seq <= lastValidSeq) {
    Serial.println("[SECURITY] Rejected replayed/out-of-order SEQ=" + String(seq) + " (last=" + String(lastValidSeq) + ")");
    return false;
  }

  lastValidSeq = seq;
  return true;
}

void parsePacket(String packet) {
  // إعادة ضبط الحالات الافتراضية لمنع ثبات اللمبة الصفراء أو الحمراء
  eqStatus = "NORMAL";
  fireStatus = "NORMAL";
  waterDistance = 50.0;
  rainValue = 4095;

  String value;
  
  value = getValue(packet, "EQ");
  if (value != "") eqStatus = value;

  value = getValue(packet, "WATER");
  if (value != "") waterDistance = value.toFloat();

  value = getValue(packet, "FIRE");
  if (value != "") fireStatus = value;

  value = getValue(packet, "T");
  if (value != "") temperature = value.toFloat();

  value = getValue(packet, "H");
  if (value != "") humidity = value.toFloat();

  value = getValue(packet, "MQ");
  if (value != "") mq2Value = value.toInt();

  value = getValue(packet, "RAIN");
  if (value != "") rainValue = value.toInt();

  value = getValue(packet, "FLAME");
  if (value != "") flameCount = value.toInt();

  value = getValue(packet, "DIR");
  if (value != "") flameDirection = value;

  value = getValue(packet, "DG");
  if (value != "") dynamicG = value.toFloat();
}

// =====================================================
// DANGER STATE
// =====================================================
bool dangerState() {
  bool eqDanger = (eqStatus == "STRONG");
  bool fireDanger = (fireStatus == "DANGER");
  bool floodDanger = (waterDistance <= FLOOD_DANGER_CM);
  bool rainDanger = (rainValue <= RAIN_DANGER);

  return eqDanger || fireDanger || floodDanger || rainDanger;
}

// =====================================================
// WARNING STATE
// =====================================================
bool warningState() {
  bool eqWarning = (eqStatus == "LIGHT");
  bool fireWarning = (fireStatus == "WARNING");
  bool floodWarning = (waterDistance <= FLOOD_WARNING_CM && waterDistance > FLOOD_DANGER_CM);
  bool rainWarning = (rainValue <= RAIN_WARNING && rainValue > RAIN_DANGER);

  return eqWarning || fireWarning || floodWarning || rainWarning;
}

void updateLEDs() {
  if (dangerState()) {
    digitalWrite(LED_GREEN, LOW); 
    digitalWrite(LED_YELLOW, LOW); 
    digitalWrite(LED_RED, HIGH);
  } else if (warningState()) {
    digitalWrite(LED_GREEN, LOW); 
    digitalWrite(LED_YELLOW, HIGH); // ستعمل فقط عند وجود تحذير حقيقي وتفصل فور انتهائه
    digitalWrite(LED_RED, LOW);
  } else {
    digitalWrite(LED_GREEN, HIGH); 
    digitalWrite(LED_YELLOW, LOW); 
    digitalWrite(LED_RED, LOW);
  }
}

void updateBuzzers() {
  if (dangerState()) {
    digitalWrite(BUZZER_1, HIGH);
    digitalWrite(BUZZER_2, HIGH);
    return;
  }
  if (warningState()) {
    if (millis() - lastBuzzer >= 300) {
      lastBuzzer = millis();
      buzzerState = !buzzerState;
      digitalWrite(BUZZER_1, buzzerState);
      digitalWrite(BUZZER_2, LOW);
    }
    return;
  }
  digitalWrite(BUZZER_1, LOW);
  digitalWrite(BUZZER_2, LOW);
}

// =====================================================
// OLED DISPLAY PAGES
// =====================================================
void displayPage0() {
  oled.setFont(u8g2_font_6x10_tf);
  oled.drawStr(0, 10, "RECEIVER MONITOR");
  String eq = "EQ: " + eqStatus;
  oled.drawStr(0, 22, eq.c_str());
  String fire = "FIRE: " + fireStatus;
  oled.drawStr(0, 34, fire.c_str());
  String water = "WATER: " + String(waterDistance, 1) + "cm";
  oled.drawStr(0, 46, water.c_str());
  oled.drawStr(0, 58, loraLinkActive ? "LORA: AUTH OK" : "LORA: SIGNAL LOST");
}

void displayPage1() {
  oled.setFont(u8g2_font_6x10_tf);
  oled.drawStr(0, 10, "EARTHQUAKE & WATER");
  oled.drawStr(0, 23, ("Dynamic G: " + String(dynamicG, 3)).c_str());
  oled.drawStr(0, 36, ("EQ Status: " + eqStatus).c_str());
  oled.drawStr(0, 49, ("Water: " + String(waterDistance, 1) + " cm").c_str());
  oled.drawStr(0, 62, ("Temp: " + String(temperature, 1) + " C").c_str());
}

void displayPage2() {
  oled.setFont(u8g2_font_6x10_tf);
  oled.drawStr(0, 10, "FIRE & GAS MONITOR");
  oled.drawStr(0, 22, ("MQ2: " + String(mq2Value)).c_str());
  oled.drawStr(0, 34, ("Flame: " + String(flameCount)).c_str());
  oled.drawStr(0, 46, ("Dir: " + flameDirection).c_str());
  oled.drawStr(0, 58, ("T:" + String(temperature, 1) + "C H:" + String(humidity, 0) + "%").c_str());
}

void displayPage3() {
  oled.setFont(u8g2_font_6x10_tf);
  oled.drawStr(0, 10, "WEATHER & RAIN");
  oled.drawStr(0, 23, ("Rain ADC: " + String(rainValue)).c_str());
  oled.drawStr(0, 36, ("Water Dist: " + String(waterDistance, 1) + "cm").c_str());
  oled.drawStr(0, 49, ("Temp: " + String(temperature, 1) + " C").c_str());
  oled.drawStr(0, 62, ("Humidity: " + String(humidity, 0) + "%").c_str());
}

void updateDisplay() {
  if (millis() - lastPageChange >= PAGE_INTERVAL) {
    lastPageChange = millis();
    displayPage++;
    if (displayPage > 3) displayPage = 0;
  }
  oled.firstPage();
  do {
    if (displayPage == 0) displayPage0();
    else if (displayPage == 1) displayPage1();
    else if (displayPage == 2) displayPage2();
    else displayPage3();
  } while (oled.nextPage());
}

// =====================================================
// SETUP
// =====================================================
void setup() {
  Serial.begin(115200);
  delay(500);

  pinMode(LED_GREEN, OUTPUT); 
  pinMode(LED_YELLOW, OUTPUT); 
  pinMode(LED_RED, OUTPUT);
  
  digitalWrite(LED_GREEN, LOW); 
  digitalWrite(LED_YELLOW, LOW); 
  digitalWrite(LED_RED, LOW);

  pinMode(BUZZER_1, OUTPUT); 
  pinMode(BUZZER_2, OUTPUT);
  
  digitalWrite(BUZZER_1, LOW); 
  digitalWrite(BUZZER_2, LOW);

  Wire.begin(21, 22);
  oled.begin();
  oled.clearBuffer();
  oled.setFont(u8g2_font_6x10_tf);
  oled.drawStr(0, 15, "DISASTER ALERT");
  oled.drawStr(0, 30, "RECEIVER NODE");
  oled.drawStr(0, 45, "STARTING...");
  oled.sendBuffer();

  if (!initLoRa()) {
    while (true) {
      digitalWrite(LED_RED, HIGH); delay(300);
      digitalWrite(LED_RED, LOW); delay(300);
    }
  }
  delay(1000);
  lastPacketTime = millis();
}

// =====================================================
// LOOP
// =====================================================
void loop() {
  int packetSize = LoRa.parsePacket();
  if (packetSize > 0 && packetSize <= MAX_LORA_PACKET_BYTES) {
    String packet = "";
    packet.reserve(packetSize);
    while (LoRa.available() && packet.length() < MAX_LORA_PACKET_BYTES) {
      packet += (char)LoRa.read();
    }

    // Cryptographic HMAC-SHA256 + anti-replay sequence verification
    if (packet.indexOf("EQ=") != -1 &&
        packet.indexOf("WATER=") != -1 &&
        packet.indexOf("FIRE=") != -1 &&
        verifyPacketAuth(packet)) {
      parsePacket(packet);
      lastPacketTime = millis();
      loraLinkActive = true;
    } else {
      rejectedPackets++;
      Serial.println("[SECURITY] Rejected unauthenticated or replayed LoRa packet.");
    }
  } else if (packetSize > MAX_LORA_PACKET_BYTES) {
    while (LoRa.available()) {
      LoRa.read();
    }
    rejectedPackets++;
    Serial.println("[SECURITY] Dropped oversized LoRa packet.");
  }

  // Flag signal loss explicitly on OLED instead of showing false-safe ACTIVE
  if (millis() - lastPacketTime > PACKET_TIMEOUT) {
    loraLinkActive = false;
    eqStatus = "NORMAL";
    fireStatus = "NORMAL";
    waterDistance = 50.0;
    rainValue = 4095;
  }

  updateLEDs();
  updateBuzzers();

  if (millis() - lastDisplay >= 100) {
    lastDisplay = millis();
    updateDisplay();
  }
  
  delay(2);
}
