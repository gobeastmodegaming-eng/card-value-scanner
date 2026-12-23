import React, { useRef, useState } from "react";
import {
  ActivityIndicator, Alert, Image, SafeAreaView, ScrollView, StatusBar,
  StyleSheet, Text, TextInput, TouchableOpacity, View
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";

export default function App() {
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [search, setSearch] = useState("");
  const [askingPrice, setAskingPrice] = useState("");
  const camera = useRef(null);

  const takePhoto = async () => {
    if (!camera.current) return;
    try {
      const result = await camera.current.takePictureAsync({ quality: 0.85 });
      setPhoto(result.uri);
      setCameraOpen(false);
      Alert.alert(
        "Photo captured",
        "The image is saved for the next step. Automatic card identification and live market pricing still need to be connected."
      );
    } catch (error) {
      Alert.alert("Camera error", "We couldn't capture that card. Please try again.");
    }
  };

  if (!permission) {
    return <View style={styles.center}><ActivityIndicator color="#8B5CF6" /></View>;
  }

  if (cameraOpen) {
    if (!permission.granted) {
      return (
        <SafeAreaView style={styles.permissionScreen}>
          <Text style={styles.title}>Camera access</Text>
          <Text style={styles.muted}>Card Scanner needs camera access to photograph cards.</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={requestPermission}>
            <Text style={styles.primaryText}>Allow camera</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setCameraOpen(false)}><Text style={styles.link}>Go back</Text></TouchableOpacity>
        </SafeAreaView>
      );
    }
    return (
      <View style={styles.cameraScreen}>
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
        <SafeAreaView style={styles.cameraOverlay}>
          <TouchableOpacity onPress={() => setCameraOpen(false)} style={styles.closeButton}>
            <Text style={styles.primaryText}>✕  Close</Text>
          </TouchableOpacity>
          <View style={styles.scanFrame} />
          <Text style={styles.cameraHint}>Fit one card inside the frame</Text>
          <TouchableOpacity style={styles.shutter} onPress={takePhoto}><View style={styles.shutterInner} /></TouchableOpacity>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>COLLECTOR TOOLKIT</Text>
            <Text style={styles.title}>Card<Text style={{color:"#A78BFA"}}>Value</Text></Text>
          </View>
          <View style={styles.avatar}><Text style={styles.avatarText}>CV</Text></View>
        </View>

        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>KNOW WHAT IT'S WORTH</Text>
          <Text style={styles.heroTitle}>Scan a card.{ "\n" }Spot the deal.</Text>
          <Text style={styles.heroCopy}>Compare a seller's asking price with market value before you buy.</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={() => setCameraOpen(true)}>
            <Text style={styles.primaryText}>▣  Open card scanner</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Quick value check</Text>
        <View style={styles.panel}>
          <Text style={styles.fieldLabel}>CARD NAME OR SET NUMBER</Text>
          <TextInput value={search} onChangeText={setSearch} placeholder="e.g. Charizard 4/102" placeholderTextColor="#77778A" style={styles.input} />
          <Text style={styles.fieldLabel}>SELLER'S ASKING PRICE ($)</Text>
          <TextInput value={askingPrice} onChangeText={setAskingPrice} placeholder="0.00" placeholderTextColor="#77778A" keyboardType="decimal-pad" style={styles.input} />
          <View style={styles.valueRow}>
            <View><Text style={styles.valueLabel}>MARKET VALUE</Text><Text style={styles.valuePending}>— —</Text></View>
            <View style={styles.valueDivider} />
            <View><Text style={styles.valueLabel}>PRICE CHECK</Text><Text style={styles.valuePending}>Awaiting data</Text></View>
          </View>
          <Text style={styles.disclaimer}>Market pricing will appear here once card identification and sold-listing data are connected.</Text>
        </View>

        {photo && <View style={styles.panel}>
          <Text style={styles.sectionTitle}>Last captured card</Text>
          <Image source={{ uri: photo }} style={styles.preview} />
          <Text style={styles.muted}>Photo captured. Card identification is not active yet.</Text>
        </View>}

        <Text style={styles.sectionTitle}>How it works</Text>
        <View style={styles.steps}>
          <Text style={styles.step}>01  <Text style={styles.stepText}>Scan the front of a card</Text></Text>
          <Text style={styles.step}>02  <Text style={styles.stepText}>Check recent market sales</Text></Text>
          <Text style={styles.step}>03  <Text style={styles.stepText}>Compare value vs. asking price</Text></Text>
        </View>
        <Text style={styles.footer}>CARDVALUE • EARLY BUILD</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:"#0B0B12"}, content:{padding:22,paddingBottom:40},
  center:{flex:1,backgroundColor:"#0B0B12",alignItems:"center",justifyContent:"center"},
  header:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:26},
  eyebrow:{color:"#A78BFA",fontSize:10,fontWeight:"800",letterSpacing:2},
  title:{color:"#FFFFFF",fontSize:29,fontWeight:"900",letterSpacing:-1},
  avatar:{width:42,height:42,borderRadius:14,backgroundColor:"#241B3D",alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:"#5B3C91"},
  avatarText:{color:"#C4B5FD",fontWeight:"900"},
  hero:{backgroundColor:"#171326",borderRadius:24,padding:22,borderWidth:1,borderColor:"#35264F",marginBottom:28},
  heroEyebrow:{color:"#C4B5FD",fontSize:10,fontWeight:"800",letterSpacing:1.8},
  heroTitle:{color:"#FFFFFF",fontSize:34,fontWeight:"900",lineHeight:39,marginTop:10},
  heroCopy:{color:"#B6B2C5",fontSize:14,lineHeight:21,marginTop:10,marginBottom:20},
  primaryButton:{backgroundColor:"#8B5CF6",paddingVertical:15,paddingHorizontal:18,borderRadius:14,alignItems:"center"},
  primaryText:{color:"#FFFFFF",fontWeight:"800",fontSize:15},
  sectionTitle:{color:"#FFFFFF",fontSize:18,fontWeight:"800",marginBottom:13},
  panel:{backgroundColor:"#15151F",borderRadius:20,padding:17,borderWidth:1,borderColor:"#292936",marginBottom:25},
  fieldLabel:{color:"#9B98AA",fontSize:10,fontWeight:"800",letterSpacing:1.1,marginTop:8,marginBottom:8},
  input:{backgroundColor:"#0D0D15",borderColor:"#30303E",borderWidth:1,borderRadius:12,padding:14,color:"#FFFFFF",fontSize:15,marginBottom:13},
  valueRow:{flexDirection:"row",alignItems:"center",paddingVertical:15,borderTopWidth:1,borderTopColor:"#30303E",marginTop:4},
  valueRowDummy:{}, valueLabel:{color:"#9693A5",fontSize:9,fontWeight:"800",letterSpacing:1},
  valuePending:{color:"#FFFFFF",fontSize:17,fontWeight:"800",marginTop:6},
  valueDivider:{width:1,height:35,backgroundColor:"#383747",marginHorizontal:22},
  disclaimer:{color:"#777487",fontSize:11,lineHeight:16},
  steps:{backgroundColor:"#15151F",borderRadius:18,padding:17,gap:14},
  step:{color:"#A78BFA",fontWeight:"900",fontSize:13}, stepText:{color:"#E7E5EE",fontWeight:"600"},
  footer:{color:"#5E5B6C",textAlign:"center",fontSize:9,letterSpacing:2,marginTop:30},
  cameraScreen:{flex:1,backgroundColor:"#000"},cameraOverlay:{flex:1,alignItems:"center",justifyContent:"space-between",padding:25},
  closeButton:{alignSelf:"flex-start",backgroundColor:"#171326CC",padding:12,borderRadius:12},
  scanFrame:{width:"82%",aspectRatio:0.72,borderWidth:2,borderColor:"#A78BFA",borderRadius:18,backgroundColor:"transparent"},
  cameraHint:{color:"#FFF",fontWeight:"700",backgroundColor:"#0009",padding:10,borderRadius:10},
  shutter:{width:76,height:76,borderRadius:40,borderWidth:5,borderColor:"#FFF",alignItems:"center",justifyContent:"center",marginBottom:15},
  shutterInner:{width:58,height:58,borderRadius:30,backgroundColor:"#FFF"},
  permissionScreen:{flex:1,backgroundColor:"#0B0B12",justifyContent:"center",padding:25,gap:18},
  muted:{color:"#A5A2B2",fontSize:13,lineHeight:20},link:{color:"#C4B5FD",textAlign:"center",padding:15},
  preview:{width:150,height:210,borderRadius:12,marginBottom:12}
});
