import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, Image, SafeAreaView, ScrollView, StatusBar,
  StyleSheet, Text, TextInput, TouchableOpacity, View, KeyboardAvoidingView, Platform
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as SecureStore from "expo-secure-store";

const API = "https://api.tcgdetect.com";
const KEY_NAME = "tcgdetect_api_key";

function firstCard(data) {
  if (!data) return null;
  if (data.card) return data.card;
  if (data.match) return data.match;
  if (data.identification) return data.identification;
  if (Array.isArray(data.cards) && data.cards.length) return data.cards[0];
  if (Array.isArray(data.candidates) && data.candidates.length) return data.candidates[0].card || data.candidates[0];
  if (data.result && typeof data.result === "object") return data.result.card || data.result;
  return null;
}

function money(value) {
  const n = Number(value);
  return Number.isFinite(n) ? "$" + n.toFixed(2) : "—";
}

export default function App() {
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [keyReady, setKeyReady] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [card, setCard] = useState(null);
  const [prices, setPrices] = useState(null);
  const [askingPrice, setAskingPrice] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Add your free API key to start scanning.");
  const camera = useRef(null);

  useEffect(() => {
    SecureStore.getItemAsync(KEY_NAME).then(key => {
      if (key) { setApiKey(key); setKeyReady(true); setStatus("Ready to scan."); }
    }).catch(() => setStatus("Add your API key to start scanning."));
  }, []);

  const saveKey = async () => {
    const clean = apiKey.trim();
    if (!clean.startsWith("tcgdev_live_")) {
      Alert.alert("Check the API key", "It should start with tcgdev_live_.");
      return;
    }
    try {
      await SecureStore.setItemAsync(KEY_NAME, clean);
      setApiKey(clean); setKeyReady(true); setStatus("API key saved securely on this phone.");
      Alert.alert("Connected", "Your API key is saved securely on this device.");
    } catch (e) {
      Alert.alert("Couldn't save key", "Please try again.");
    }
  };

  const request = async (path, options = {}) => {
    const response = await fetch(API + path, {
      ...options,
      headers: { Authorization: "Bearer " + apiKey.trim(), ...(options.headers || {}) }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = body.message || body.error || (response.status === 429 ? "Daily free scan limit reached. Try again tomorrow." : "API request failed (" + response.status + ").");
      throw new Error(message);
    }
    return body;
  };

  const loadPrices = async foundCard => {
    const id = foundCard?.id || foundCard?.card_id;
    if (!id) { setPrices(null); return; }
    const data = await request("/v1/prices?card_id=" + encodeURIComponent(id));
    setPrices(data.prices || data);
  };

  const identifyPhoto = async result => {
    if (!apiKey.trim()) {
      Alert.alert("API key needed", "Add your free TCGdetect API key first.");
      return;
    }
    if (!result?.base64) {
      Alert.alert("Photo unavailable", "Please take the photo again.");
      return;
    }
    setPhoto(result.uri); setCard(null); setPrices(null); setBusy(true);
    setStatus("Identifying card photo…");
    try {
      const mime = "image/jpeg";
      const data = await request("/v1/identify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "cardvalue-" + Date.now() },
        body: JSON.stringify({ front: "data:" + mime + ";base64," + result.base64 })
      });
      const found = firstCard(data);
      if (!found) throw new Error("The service didn't return a clear card match. Try a brighter, closer photo with only one card.");
      setCard(found);
      setStatus("Card identified. Loading available market prices…");
      await loadPrices(found);
      setStatus("Identification complete. Check the card details before relying on the value.");
    } catch (error) {
      setStatus(error.message || "Could not identify this card.");
      Alert.alert("Scan couldn't finish", error.message || "Please try again.");
    } finally { setBusy(false); }
  };

  const takePhoto = async () => {
    if (!camera.current || busy) return;
    try {
      const result = await camera.current.takePictureAsync({ quality: 0.88, base64: true });
      setCameraOpen(false);
      await identifyPhoto(result);
    } catch (error) {
      Alert.alert("Camera error", "We couldn't capture that card. Please try again.");
    }
  };

  const manualSearch = async () => {
    if (!apiKey.trim() || !search.trim()) {
      Alert.alert("Missing information", "Enter your API key and a card name or number.");
      return;
    }
    setBusy(true); setCard(null); setPrices(null); setStatus("Searching card catalog…");
    try {
      const data = await request("/v1/cards/find?q=" + encodeURIComponent(search.trim()));
      const found = firstCard(data);
      if (!found) throw new Error("No card match found. Try the exact name and collector number.");
      setCard(found); await loadPrices(found);
      setStatus("Catalog match found. Verify set, number and variant.");
    } catch (error) {
      setStatus(error.message || "Search failed.");
      Alert.alert("Search failed", error.message || "Please try again.");
    } finally { setBusy(false); }
  };

  const clearKey = async () => {
    await SecureStore.deleteItemAsync(KEY_NAME);
    setApiKey(""); setKeyReady(false); setStatus("API key removed from this phone.");
  };

  const raw = prices?.raw_nm || prices?.raw_pc || null;
  const market = raw?.price ?? raw?.price_usd ?? null;
  const ask = Number(askingPrice);
  const marketNumber = Number(market);
  const hasComparison = askingPrice.trim() !== "" && Number.isFinite(ask) && Number.isFinite(marketNumber);
  const difference = hasComparison ? marketNumber - ask : null;
  const title = card?.name || card?.card_name || "Identified card";
  const setName = card?.set_name || card?.set || "Set not supplied";
  const number = card?.number || card?.collector_number || "—";
  const rarity = card?.rarity || "—";

  if (!permission) return <View style={styles.center}><ActivityIndicator color="#A78BFA" /></View>;

  if (cameraOpen) {
    if (!permission.granted) return (
      <SafeAreaView style={styles.permissionScreen}>
        <Text style={styles.title}>Camera access</Text>
        <Text style={styles.muted}>CardValue needs camera access to photograph the front of a card.</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={requestPermission}><Text style={styles.primaryText}>Allow camera</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setCameraOpen(false)}><Text style={styles.link}>Go back</Text></TouchableOpacity>
      </SafeAreaView>
    );
    return (
      <View style={styles.cameraScreen}>
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
        <SafeAreaView style={styles.cameraOverlay}>
          <TouchableOpacity onPress={() => setCameraOpen(false)} style={styles.closeButton}><Text style={styles.primaryText}>✕  Close</Text></TouchableOpacity>
          <View style={styles.scanFrame}><Text style={styles.frameText}>ONE CARD</Text></View>
          <Text style={styles.cameraHint}>Fill the frame • avoid glare • use good light</Text>
          <TouchableOpacity style={styles.shutter} onPress={takePhoto}><View style={styles.shutterInner} /></TouchableOpacity>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{flex:1}}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View><Text style={styles.eyebrow}>COLLECTOR TOOLKIT</Text><Text style={styles.title}>Card<Text style={{color:"#A78BFA"}}>Value</Text></Text></View>
          <View style={styles.avatar}><Text style={styles.avatarText}>CV</Text></View>
        </View>

        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>SCAN • IDENTIFY • COMPARE</Text>
          <Text style={styles.heroTitle}>Know the card.{ "\n" }Check the deal.</Text>
          <Text style={styles.heroCopy}>Photograph one card to look up its catalog match and available market-price snapshots.</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={() => setCameraOpen(true)} disabled={busy}>
            <Text style={styles.primaryText}>▣  Scan a card</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>Free data connection</Text>
          <Text style={styles.muted}>Create a free TCGdetect developer key. It stays in this phone's secure storage and is sent directly to TCGdetect.</Text>
          <TextInput value={apiKey} onChangeText={setApiKey} placeholder={keyReady ? "Saved API key (enter to replace)" : "tcgdev_live_…"} placeholderTextColor="#77778A" autoCapitalize="none" autoCorrect={false} secureTextEntry style={styles.input} />
          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.smallButton} onPress={saveKey}><Text style={styles.primaryText}>Save API key</Text></TouchableOpacity>
            {keyReady && <TouchableOpacity style={styles.secondaryButton} onPress={clearKey}><Text style={styles.muted}>Remove</Text></TouchableOpacity>}
          </View>
          <Text style={styles.status}>{status}</Text>
          <Text style={styles.tiny}>Free API limits: 20 photo identifications per UTC day and 1,000 catalog/price requests per UTC day. Limits can change.</Text>
          <Text style={styles.linkInline} onPress={() => Alert.alert("Get a free key", "Open tcgdetect.com/developers, sign in, then choose Settings → Developer API. Create a key beginning tcgdev_live_.")}>How to get a free key</Text>
        </View>

        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>Search without a photo</Text>
          <TextInput value={search} onChangeText={setSearch} placeholder="Card name or collector number" placeholderTextColor="#77778A" style={styles.input} />
          <TouchableOpacity style={styles.secondaryAction} onPress={manualSearch} disabled={busy}><Text style={styles.primaryText}>Search card catalog</Text></TouchableOpacity>
        </View>

        {busy && <View style={styles.loading}><ActivityIndicator color="#A78BFA" /><Text style={styles.muted}>Working…</Text></View>}

        {photo && <Image source={{uri:photo}} style={styles.preview} />}
        {card && <View style={styles.panel}>
          <Text style={styles.sectionTitle}>Card match — verify before buying</Text>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text style={styles.muted}>{setName}  •  #{number}  •  {rarity}</Text>
          {card.image_url ? <Image source={{uri:card.image_url}} style={styles.cardImage} resizeMode="contain" /> : null}
          <Text style={styles.fieldLabel}>SELLER'S ASKING PRICE ($)</Text>
          <TextInput value={askingPrice} onChangeText={setAskingPrice} placeholder="0.00" placeholderTextColor="#77778A" keyboardType="decimal-pad" style={styles.input} />
          <View style={styles.valueRow}>
            <View style={{flex:1}}><Text style={styles.valueLabel}>AVAILABLE MARKET SNAPSHOT</Text><Text style={styles.value}>{market == null ? "No price found" : money(market)}</Text><Text style={styles.tiny}>{raw?.source || "Source not supplied"} {raw?.snapshot_date ? "• " + raw.snapshot_date : ""}</Text></View>
            <View style={styles.valueDivider}/>
            <View style={{flex:1}}><Text style={styles.valueLabel}>VS. ASKING PRICE</Text><Text style={[styles.value,{color: difference == null ? "#FFF" : difference >= 0 ? "#86EFAC" : "#FCA5A5"}]}>{difference == null ? "—" : (difference >= 0 ? "+" : "−") + money(Math.abs(difference))}</Text><Text style={styles.tiny}>{difference == null ? "Enter asking price" : difference >= 0 ? "Below snapshot" : "Above snapshot"}</Text></View>
          </View>
          <Text style={styles.disclaimer}>A market snapshot is not a guaranteed sale price or live eBay sold-comp report. Confirm the exact printing, language, condition and variant. Identification is a suggestion, not authentication.</Text>
        </View>}

        <View style={styles.note}>
          <Text style={styles.sectionTitle}>What this version does</Text>
          <Text style={styles.muted}>• Takes a photo of one card and requests a catalog match.{"\n"}• Looks up the latest stored single-card price snapshot.{"\n"}• Compares that snapshot with the asking price you enter.</Text>
          <Text style={styles.warning}>Multi-card AR tracking, live moving overlays, sports-card coverage and eBay sold-history are not implemented in this version. No values are invented when the service has no data.</Text>
        </View>
        <Text style={styles.footer}>CARDVALUE • WORKING SCAN BUILD</Text>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:"#0B0B12"},content:{padding:20,paddingBottom:40},
  center:{flex:1,backgroundColor:"#0B0B12",alignItems:"center",justifyContent:"center"},
  header:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:22},
  eyebrow:{color:"#A78BFA",fontSize:10,fontWeight:"800",letterSpacing:2},
  title:{color:"#FFF",fontSize:29,fontWeight:"900",letterSpacing:-1},
  avatar:{width:42,height:42,borderRadius:14,backgroundColor:"#241B3D",alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:"#5B3C91"},
  avatarText:{color:"#C4B5FD",fontWeight:"900"},
  hero:{backgroundColor:"#171326",borderRadius:22,padding:20,borderWidth:1,borderColor:"#35264F",marginBottom:22},
  heroEyebrow:{color:"#C4B5FD",fontSize:10,fontWeight:"800",letterSpacing:1.5},
  heroTitle:{color:"#FFF",fontSize:32,fontWeight:"900",lineHeight:38,marginTop:9},
  heroCopy:{color:"#B6B2C5",fontSize:14,lineHeight:21,marginTop:10,marginBottom:18},
  primaryButton:{backgroundColor:"#8B5CF6",padding:15,borderRadius:13,alignItems:"center"},
  primaryText:{color:"#FFF",fontWeight:"800",fontSize:14},
  sectionTitle:{color:"#FFF",fontSize:17,fontWeight:"800",marginBottom:11},
  panel:{backgroundColor:"#15151F",borderRadius:18,padding:16,borderWidth:1,borderColor:"#292936",marginBottom:18},
  muted:{color:"#A5A2B2",fontSize:12,lineHeight:19},
  input:{backgroundColor:"#0D0D15",borderColor:"#30303E",borderWidth:1,borderRadius:11,padding:13,color:"#FFF",fontSize:14,marginTop:12,marginBottom:10},
  buttonRow:{flexDirection:"row",alignItems:"center",gap:10},
  smallButton:{backgroundColor:"#8B5CF6",paddingVertical:11,paddingHorizontal:15,borderRadius:10},
  secondaryButton:{padding:10},
  status:{color:"#C4B5FD",fontSize:12,lineHeight:18,marginTop:12},
  tiny:{color:"#777487",fontSize:10,lineHeight:15,marginTop:8},
  linkInline:{color:"#C4B5FD",fontSize:12,fontWeight:"700",marginTop:12},
  secondaryAction:{backgroundColor:"#302449",padding:13,borderRadius:11,alignItems:"center"},
  loading:{flexDirection:"row",gap:10,alignItems:"center",justifyContent:"center",padding:12},
  preview:{width:120,height:165,alignSelf:"center",resizeMode:"contain",marginBottom:16,borderRadius:10},
  cardTitle:{color:"#FFF",fontSize:22,fontWeight:"900",marginBottom:6},
  cardImage:{width:"100%",height:180,marginTop:12,marginBottom:8},
  fieldLabel:{color:"#9B98AA",fontSize:10,fontWeight:"800",letterSpacing:1,marginTop:16},
  valueRow:{flexDirection:"row",alignItems:"center",paddingVertical:15,borderTopWidth:1,borderTopColor:"#30303E",marginTop:12},
  valueLabel:{color:"#9693A5",fontSize:9,fontWeight:"800",letterSpacing:.5},
  value:{color:"#FFF",fontSize:20,fontWeight:"900",marginTop:7},
  valueDivider:{width:1,height:48,backgroundColor:"#383747",marginHorizontal:13},
  disclaimer:{color:"#777487",fontSize:10,lineHeight:15,marginTop:8},
  note:{backgroundColor:"#15151F",borderRadius:18,padding:16,borderWidth:1,borderColor:"#292936"},
  warning:{color:"#FCD34D",fontSize:11,lineHeight:17,marginTop:12},
  footer:{color:"#5E5B6C",textAlign:"center",fontSize:9,letterSpacing:2,marginTop:24},
  cameraScreen:{flex:1,backgroundColor:"#000"},
  cameraOverlay:{flex:1,alignItems:"center",justifyContent:"space-between",padding:22},
  closeButton:{alignSelf:"flex-start",backgroundColor:"#171326CC",padding:12,borderRadius:12},
  scanFrame:{width:"82%",aspectRatio:.72,borderWidth:2,borderColor:"#A78BFA",borderRadius:18,alignItems:"center",justifyContent:"flex-end",paddingBottom:10},
  frameText:{color:"#FFF",fontSize:10,fontWeight:"900",letterSpacing:2,backgroundColor:"#171326AA",padding:7,borderRadius:6},
  cameraHint:{color:"#FFF",fontWeight:"700",backgroundColor:"#0009",padding:10,borderRadius:10,textAlign:"center"},
  shutter:{width:76,height:76,borderRadius:40,borderWidth:5,borderColor:"#FFF",alignItems:"center",justifyContent:"center",marginBottom:12},
  shutterInner:{width:58,height:58,borderRadius:30,backgroundColor:"#FFF"},
  permissionScreen:{flex:1,backgroundColor:"#0B0B12",justifyContent:"center",padding:25,gap:18},
  link:{color:"#C4B5FD",textAlign:"center",padding:15}
});
