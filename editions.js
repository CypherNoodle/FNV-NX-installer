export const titleId = 0x425307e0;
export const updateFiles = ['default.xexp', 'Update.bsa', 'Update.esm'];

const updateBsa = '520881b798a37b31505a2af751f0739b3f3ff8d729621360b71b9d2ef88df5a7';

export const editions = new Map(Object.entries({
  '28D1E279': {
    language: 'Italian',
    // Original disc and previously accepted copies padded by one byte.
    fileSizes: { 'Fallout.ini': [19928, 19929] },
    verifySourceSignature: true,
    updateVersion: '0.0.5.x',
    updatePackage: 'tu00000006_00000000',
  },
  '4AC955AA': {
    language: 'Spanish',
    updateVersion: '0.0.5.3',
    updatePackage: 'tu00000003_00000000',
    xexHash: '4bda9f98ec3c46865f78aa678016e2678bd66625f6737d41cdd17f3bab0b40ac',
    updateHashes: {
      'default.xexp': '0173f1e8045e546035ecd968263231d9baaf73194c4c12f18ba58303571f8c7f',
      'Update.bsa': updateBsa,
      'Update.esm': '4d18888578680196864df2552a008e0bd87ef29df570fabe6dc1186d13e6b1c5',
    },
  },
  '6470401C': {
    language: 'English',
    updateVersion: '0.0.5.1',
    updatePackage: 'tu00000001_00000000',
    xexHash: 'e590e7c109b5a79dd25037266d353c45217594b3990d3278e4e5358c4646bb6a',
    updateHashes: {
      'default.xexp': 'f79ee6e61a2bf62952c77bf0f52ef09df8f63b8ba3839941be49658e07c4d268',
      'Update.bsa': updateBsa,
      'Update.esm': 'd9fe8edf5fc5d104874d66b4ed1fb29527d358365c8a52fe510c68da2d53c3b3',
    },
  },
  '78FF7252': {
    language: 'French',
    updateVersion: '0.0.5.5',
    updatePackage: 'tu00000005_00000000',
    xexHash: '4a2f00e33c1319b0e2f618c9cb1df1499db8930124495f8b7db81d574d9c96c7',
    fileSizes: { 'Fallout.ini': 19928 },
    updateHashes: {
      'default.xexp': '7a1a5ff0f3e33f42e13b2783f2d150f71f355ed33faa23aa8ac38c9e5a06e962',
      'Update.bsa': updateBsa,
      'Update.esm': '04cb042601c2eb6563a36c4c076c2b1df1bcbd85e40b5af5626aa27536deb763',
    },
  },
}));
