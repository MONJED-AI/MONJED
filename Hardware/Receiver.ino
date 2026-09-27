#include <SPI.h>
#include <LoRa.h>
#include <Wire.h>
#include <U8g2lib.h>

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
// THRESHOLDS
// =====================================================
#define FLOOD_WARNING_CM 20.4
#define FLOOD_DANGER_CM  20.4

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
  String searchKey = key + "=";
  int start = packet.indexOf(searchKey);
  if (start == -1) return "";
  start += searchKey.length();
  int end = packet.indexOf(",", start);
  if (end == -1) end = packet.length();
  return packet.substring(start, end);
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
  oled.drawStr(0, 58, "LORA: ACTIVE");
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
  if (packetSize) {
    String packet = "";
    while (LoRa.available()) {
      packet += (char)LoRa.read();
    }
    
    // فلتر منع التشويش وقبول الحزم الصحيحة فقط
    if (packet.indexOf("EQ=") != -1 && packet.indexOf("WATER=") != -1 && packet.indexOf("FIRE=") != -1) {
      parsePacket(packet);
      lastPacketTime = millis(); // تحديث وقت آخر حزمة مستلمة بنجاح
    }
  }

  // ميزة الأمان: لو انقطعت الإشارة تماماً يرجع النظام للوضع الطبيعي تلقائياً
  if (millis() - lastPacketTime > PACKET_TIMEOUT) {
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
