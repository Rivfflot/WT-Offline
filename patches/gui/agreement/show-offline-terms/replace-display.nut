    let agreementIsChinese = isChineseVersion() || isChineseHarmonized()
    textObj.setValue(agreementIsChinese ? offlineAgreementChinese : wordHyphenation(offlineAgreementEnglish))
    let hasOneOkBtn = this.isForView
