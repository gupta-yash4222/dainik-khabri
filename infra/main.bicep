// Azure Container Apps hosting for Dainik Khabari (see README "Azure Container Apps").
// Creates: Log Analytics (capped), a storage account with a file share for saved e-paper editions,
// a consumption-only Container Apps environment, and the app pulling its image from ghcr.io.

@description('Azure region; defaults to the resource group region.')
param location string = resourceGroup().location

@description('Container app name; also used in the public URL.')
param appName string = 'dainik-khabari'

@description('Full image reference, e.g. ghcr.io/<github-user>/dainik-khabari:latest')
param image string

@description('GitHub user that owns the image package. Leave empty if the package is public.')
param ghcrUsername string = ''

@secure()
@description('GitHub classic token with only the read:packages scope. Leave empty if the package is public.')
param ghcrToken string = ''

@secure()
param aiApiKey string

@secure()
param tavilyApiKey string

@secure()
@description('Passcode she enters once per device. Strongly recommended on a public URL.')
param appPasscode string

param aiBaseUrl string = 'https://generativelanguage.googleapis.com/v1beta/openai/'
param aiModel string = 'gemini-3.5-flash-lite'
param aiVisionModel string = 'gemini-3.5-flash-lite'

@description('Optional stronger model for fact-checking; empty uses aiModel.')
param aiVerifyModel string = ''

@description('0 = scale to zero when idle (nearly free, first request after idle takes ~10 s). 1 = always warm.')
@allowed([0, 1])
param minReplicas int = 0

var suffix = uniqueString(resourceGroup().id)
var shareName = 'epaper'
var useRegistryLogin = !empty(ghcrUsername) && !empty(ghcrToken)

resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: 'dk-logs-${suffix}'
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
    // Hard cap so logs can never eat into the monthly credits.
    workspaceCapping: { dailyQuotaGb: json('0.1') }
  }
}

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'dkdata${suffix}'
  location: location
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    allowBlobPublicAccess: false
  }
}

resource share 'Microsoft.Storage/storageAccounts/fileServices/shares@2023-05-01' = {
  name: '${storage.name}/default/${shareName}'
  properties: { shareQuota: 1 }
}

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: '${appName}-env'
  location: location
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: logs.properties.customerId
        sharedKey: logs.listKeys().primarySharedKey
      }
    }
  }
}

resource environmentStorage 'Microsoft.App/managedEnvironments/storages@2024-03-01' = {
  parent: environment
  name: 'epaper'
  properties: {
    azureFile: {
      accountName: storage.name
      accountKey: storage.listKeys().keys[0].value
      shareName: shareName
      accessMode: 'ReadWrite'
    }
  }
  dependsOn: [share]
}

var baseSecrets = [
  { name: 'ai-api-key', value: aiApiKey }
  { name: 'tavily-api-key', value: tavilyApiKey }
  { name: 'app-passcode', value: appPasscode }
]

var baseEnv = [
  { name: 'AI_BASE_URL', value: aiBaseUrl }
  { name: 'AI_API_KEY', secretRef: 'ai-api-key' }
  { name: 'AI_MODEL', value: aiModel }
  { name: 'AI_VISION_MODEL', value: aiVisionModel }
  { name: 'AI_JSON_MODE', value: 'on' }
  { name: 'SEARCH_PROVIDER', value: 'tavily' }
  { name: 'TAVILY_API_KEY', secretRef: 'tavily-api-key' }
  { name: 'APP_PASSCODE', secretRef: 'app-passcode' }
  { name: 'EPAPER_CACHE_DIR', value: '/data/epaper' }
]

resource app 'Microsoft.App/containerApps@2024-03-01' = {
  name: appName
  location: location
  properties: {
    managedEnvironmentId: environment.id
    configuration: {
      ingress: {
        external: true
        targetPort: 3000
        transport: 'auto'
        allowInsecure: false
      }
      secrets: useRegistryLogin ? concat(baseSecrets, [{ name: 'ghcr-token', value: ghcrToken }]) : baseSecrets
      registries: useRegistryLogin
        ? [{ server: 'ghcr.io', username: ghcrUsername, passwordSecretRef: 'ghcr-token' }]
        : []
    }
    template: {
      containers: [
        {
          name: 'web'
          image: image
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: empty(aiVerifyModel) ? baseEnv : concat(baseEnv, [{ name: 'AI_VERIFY_MODEL', value: aiVerifyModel }])
          volumeMounts: [{ volumeName: 'epaper', mountPath: '/data' }]
        }
      ]
      volumes: [
        {
          name: 'epaper'
          storageType: 'AzureFile'
          storageName: environmentStorage.name
          // The image runs as the non-root "node" user (uid/gid 1000).
          mountOptions: 'uid=1000,gid=1000,dir_mode=0750,file_mode=0640'
        }
      ]
      scale: {
        minReplicas: minReplicas
        // One replica keeps the in-memory cache and saved files in one place; plenty for one user.
        maxReplicas: 1
      }
    }
  }
}

output url string = 'https://${app.properties.configuration.ingress.fqdn}'
