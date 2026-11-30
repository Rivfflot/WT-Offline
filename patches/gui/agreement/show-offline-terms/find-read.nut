let readEula = @(prefix, postfix) readPackedText($"%langTxt/{prefix}eula{postfix}.txt")
  ?? readPackedText($"%langTxt/{prefix}eula.txt")
