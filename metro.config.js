const {withNativeWind}=require('nativewind/metro')
module.exports=withNativeWind(require('expo/metro-config').getDefaultConfig(__dirname),{input:'./global.css'})
