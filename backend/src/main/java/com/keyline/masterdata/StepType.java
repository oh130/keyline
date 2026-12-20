package com.keyline.masterdata;

/**
 * 공정 종류. 종류에 따라 작업대에서 하는 일이 달라진다.
 *
 * ASSEMBLY   첫 공정 고정. BOM대로 부품을 투입하고 시리얼을 발급한다.
 * PROCESS    일반 작업 (펌웨어 기록, 키캡 장착 등). 완료만 누르면 된다.
 * INSPECTION 검사. 합격/불합격을 입력하고, 불합격이면 불량 유형이 필수다.
 * PACKING    마지막 공정 고정. 끝나면 출하할 수 있는 완제품이 된다.
 */
public enum StepType {
	ASSEMBLY, PROCESS, INSPECTION, PACKING
}
