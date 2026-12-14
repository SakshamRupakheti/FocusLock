param([string]$Mode,[string]$Id)
$ErrorActionPreference='Stop'
$null=[Windows.Devices.Bluetooth.Advertisement.BluetoothLEAdvertisementPublisher,Windows.Devices.Bluetooth,ContentType=WindowsRuntime]
$null=[Windows.Devices.Bluetooth.Advertisement.BluetoothLEAdvertisementWatcher,Windows.Devices.Bluetooth,ContentType=WindowsRuntime]
$uuid=[Guid]::Parse($Id)
if($Mode -eq 'publish'){
 $pub=[Windows.Devices.Bluetooth.Advertisement.BluetoothLEAdvertisementPublisher]::new()
 $pub.Advertisement.ServiceUuids.Add($uuid)
 $pub.Start()
 for($i=0;$i -lt 95;$i++){Start-Sleep -Seconds 1; if($pub.Status -eq 'Aborted'){exit 1}}
 $pub.Stop()
}else{
 $watch=[Windows.Devices.Bluetooth.Advertisement.BluetoothLEAdvertisementWatcher]::new()
 $watch.AdvertisementFilter.Advertisement.ServiceUuids.Add($uuid)
 Register-ObjectEvent -InputObject $watch -EventName Received -SourceIdentifier focus | Out-Null
 $watch.Start()
 $end=(Get-Date).AddSeconds(95)
 while((Get-Date) -lt $end){
 $ev=Wait-Event -SourceIdentifier focus -Timeout 1
 if($ev){[Console]::WriteLine($ev.SourceEventArgs.RawSignalStrengthInDBm);Remove-Event -EventIdentifier $ev.EventIdentifier}
 }
 $watch.Stop()
}
